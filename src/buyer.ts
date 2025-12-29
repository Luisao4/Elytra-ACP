// src/buyer.ts

import AcpClient, {
  AcpAgentSort,
  AcpContractClient, // ⬅️ trocado de AcpContractClient para V2
  AcpGraduationStatus,
  AcpJob,
  AcpJobPhases,
  AcpMemo,
  AcpOnlineStatus,
} from "@virtuals-protocol/acp-node";
import readline from "readline";
import {
  BUYER_AGENT_WALLET_ADDRESS,
  BUYER_ENTITY_ID,
  WHITELISTED_WALLET_PRIVATE_KEY,
} from "./env";

// Simple terminal input function
async function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    })
  );
}

class JobQueue<T> {
  private queue: T[] = [];
  private resolvers: Array<(item: T) => void> = [];

  enqueue(item: T) {
    if (this.resolvers.length > 0) {
      const resolve = this.resolvers.shift()!;
      resolve(item);
    } else {
      this.queue.push(item);
    }
  }

  async dequeue(): Promise<T> {
    if (this.queue.length > 0) {
      return this.queue.shift()!;
    }
    return new Promise<T>((resolve) => this.resolvers.push(resolve));
  }

  get length() {
    return this.queue.length;
  }
}

type JobItem = { job: AcpJob; memoToSign?: AcpMemo };

class JobProcessor {
  private isRunning = false;

  constructor(private queue: JobQueue<JobItem>, private timeOffMs: number = 1000) {}

  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.loop();
  }

  private async loop() {
    while (true) {
      const { job, memoToSign } = await this.queue.dequeue();
      await this.process(job, memoToSign);
      await this.sleep(this.timeOffMs);
    }
  }

  private async process(job: AcpJob, memoToSign?: AcpMemo) {
    try {
      console.log(`[processJob] Job ${job.id} (phase: ${AcpJobPhases[job.phase]})`);

      if (
        job.phase === AcpJobPhases.NEGOTIATION &&
        memoToSign?.nextPhase === AcpJobPhases.TRANSACTION
      ) {
        await job.pay(job.price.toString());
        console.log(`[processJob] Paid for job ${job.id}`);
      } else if (job.phase === AcpJobPhases.EVALUATION) {
        await job.evaluate(true, "Self-evaluated and approved");
        console.log(`[onEvaluate] Job ${job.id} evaluated`);
      } else if (job.phase === AcpJobPhases.COMPLETED) {
        console.log(`[processJob] Job ${job.id} completed`);
      } else if (job.phase === AcpJobPhases.REJECTED) {
        console.log(`[processJob] Job ${job.id} rejected by seller`);
      } else {
        console.warn(`[processJob] Unknown or unhandled phase: ${job.phase}`);
      }
    } catch (err) {
      console.error(`[processJob] Job ${job.id}:`, err);
    }
  }

  private sleep(ms: number) {
    return new Promise((res) => setTimeout(res, ms));
  }
}

async function buyer() {
  console.log("\n🎯 Choose the type of analysis you want:");
  console.log("1️⃣  Optimal Major Holding");
  console.log("2️⃣  Optimal Altcoins Holding");
  console.log("3️⃣  Optimal Portfolio Allocation");
  console.log("4️⃣  Send INVALID job (for testing rejection)");
  console.log("5️⃣  Optimal Major Holding — NO requirements");
  console.log("6️⃣  Optimal Altcoins Holding — NO requirements");
  console.log("7️⃣  Optimal Portfolio Allocation — NO requirements\n");

  const choice = await askQuestion("Enter your choice (1-7): ");
  let query = "";
  let narrative = "";
  let invalid = false;
  let bare = false; // <- send empty requirements

  switch (choice) {
    case "1":
      query = "optimal major holding";
      narrative = "What is the optimal major holding?";
      break;
    case "2":
      query = "optimal altcoins holding";
      narrative = "What is the optimal altcoins holding?";
      break;
    case "3":
      query = "optimal portfolio allocation";
      narrative = "What is the optimal portfolio allocation?";
      break;
    case "4":
      query = "invalid service request";
      narrative = "This is a nonsense invalid job to trigger rejection.";
      invalid = true;
      break;
    case "5":
      query = "optimal major holding";
      bare = true; // ✅ empty requirements
      break;
    case "6":
      query = "optimal altcoins holding";
      bare = true; // ✅ empty requirements
      break;
    case "7":
      query = "optimal portfolio allocation";
      bare = true; // ✅ empty requirements
      break;
    default:
      console.log("❌ Invalid choice. Exiting.");
      process.exit(1);
  }

  const jobQueue = new JobQueue<{ job: AcpJob; memoToSign?: AcpMemo }>();
  const processor = new JobProcessor(jobQueue, 2000);
  processor.start();

  const acpClient = new AcpClient({
    acpContractClient: await AcpContractClient.build(
      WHITELISTED_WALLET_PRIVATE_KEY,
      BUYER_ENTITY_ID,
      BUYER_AGENT_WALLET_ADDRESS
      // opcional nas versões recentes:
      // "<custom-rpc-url>",
      // "<chain-config>"
    ),
    onNewTask: async (job: AcpJob, memoToSign?: AcpMemo) => {
      console.log(`[onNewTask] Job ${job.id} received`);
      jobQueue.enqueue({ job, memoToSign });
    },
    onEvaluate: async (job: AcpJob) => {
      console.log("[onEvaluate] Evaluation function called", job.memos);
      jobQueue.enqueue({ job });
    },
  });

  console.log(`\n🔍 Searching for seller offering: "${query}"...`);

  const relevantAgents = await acpClient.browseAgents(
    invalid ? "optimal portfolio allocation" : query, // keeps lookup valid for 4
    {
      cluster: "",
      sort_by: [AcpAgentSort.SUCCESSFUL_JOB_COUNT],
      top_k: 5,
      graduationStatus: AcpGraduationStatus.ALL,
      onlineStatus: AcpOnlineStatus.ALL,
    }
  );

  console.log("Relevant agents found:", relevantAgents);

  const chosenAgent = relevantAgents.find((a) =>
    a.name.toLowerCase().includes("elytra")
  );
  if (!chosenAgent) {
    console.error("❌ Seller 'Elytra' not found — make sure it's running.");
    process.exit(1);
  }

  // Try to pick an offering that matches the query when possible
  const offering =
    chosenAgent.jobOfferings.find((o) =>
      (o.name || "").toLowerCase().includes(
        query.includes("major")
          ? "major"
          : query.includes("alt")
          ? "alt"
          : query.includes("portfolio")
          ? "portfolio"
          : ""
      )
    ) || chosenAgent.jobOfferings[0];

  if (!offering) {
    console.error("❌ No offerings found on chosen seller.");
    process.exit(1);
  }

  if (invalid) {
    console.log(`\n🧾 Initiating INVALID job (for rejection test)`);
  } else if (bare) {
    console.log(`\n🧾 Initiating BARE job (no requirements payload)`);
  } else {
    console.log(`\n🧾 Initiating job with narrative: "${narrative}"`);
  }

  // Payloads
  const payload = invalid
    ? {
        nonsense_key: "INVALID_DATA_PAYLOAD",
        wallet_address_for_NFT_minting: "NOT_A_VALID_WALLET",
      }
    : bare
    ? {}
    : {
        narrative,
        wallet_address_for_NFT_minting: BUYER_AGENT_WALLET_ADDRESS,
      };

  const jobId = await offering.initiateJob(
    payload,
    BUYER_AGENT_WALLET_ADDRESS,
    new Date(Date.now() + 1000 * 60 * 60 * 24)
  );

  if (invalid) {
    console.log(`🚨 Invalid job ${jobId} sent — expecting seller to REJECT it.`);
  } else if (bare) {
    console.log(`✅ Bare job ${jobId} initiated successfully (empty requirements).`);
  } else {
    console.log(`✅ Job ${jobId} initiated successfully.`);
  }
  console.log(`[Buyer] Listening for next steps...`);

  // Keep process alive
  setInterval(() => {}, 60_000);
}

buyer();
