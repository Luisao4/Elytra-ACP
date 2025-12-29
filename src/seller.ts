// src/seller.ts
// Elytra ACP Seller Agent — ACP v2 with anti-race + NO double charge
// Calls createRequirement ONLY when the REQUEST memo doesn't already carry price fields.

import AcpClient, {
  AcpContractClientV2,
  AcpJobPhases,
  AcpJob,
  AcpMemo,
} from "@virtuals-protocol/acp-node";

import {
  SELLER_AGENT_WALLET_ADDRESS,
  SELLER_ENTITY_ID,
  WHITELISTED_WALLET_PRIVATE_KEY,
} from "./env";
import { ACPAIAgent } from "./ai-agent";

// ---------- logging cfg ----------
const LOG_LEVEL = (process.env.LOG_LEVEL || "info").toLowerCase();
const isDebug = LOG_LEVEL === "debug";
const isInfo = isDebug || LOG_LEVEL === "info";
const allowedEventTypes = new Set<string>([
  "request_accept_ok",
  "deliver_ok",
  "completed_cleanup",
  "job_error",
  "job_handle_start",
  "service_type_detected",
  "service_type_backfill",
  "transaction_no_service_type",
  "job_ignored_finalized",
  "phase_unhandled",
  "evaluation_seen",
]);

// ---------- de-dup state ----------
const seenMemoIds = new Set<number>();                 // drop same memo twice
const handledPhases = new Map<number, Set<number>>();  // jobId -> phases handled

function markHandled(jobId: number, phase: number) {
  const s = handledPhases.get(jobId) ?? new Set<number>();
  s.add(phase);
  handledPhases.set(jobId, s);
}
function unmarkHandled(jobId: number, phase: number) {
  const s = handledPhases.get(jobId);
  if (s) {
    s.delete(phase);
    if (s.size === 0) handledPhases.delete(jobId);
  }
}
function alreadyHandled(jobId: number, phase: number) {
  return handledPhases.get(jobId)?.has(phase) ?? false;
}

// ---------- simple mutex por job:fase ----------
const inFlight = new Set<string>(); // `${jobId}:${phase}`
function lockOnce(jobId: number, phase: number): boolean {
  const key = `${jobId}:${phase}`;
  if (inFlight.has(key)) return false;
  inFlight.add(key);
  return true;
}
function unlock(jobId: number, phase: number) {
  inFlight.delete(`${jobId}:${phase}`);
}

// ---------- utils ----------
function logJobEvent(
  eventType: string,
  job: AcpJob,
  details: Record<string, unknown> = {}
) {
  if (!isDebug && !allowedEventTypes.has(eventType)) return;
  const logEntry = {
    timestamp: new Date().toISOString(),
    eventType,
    jobId: job?.id,
    phase: job?.phase,
    ...details,
  };
  console.log(JSON.stringify(logEntry));
}

function log(msg: string) {
  const ts = new Date().toISOString().split("T")[1].split(".")[0];
  console.log(`[${ts}] ${msg}`);
}

// Price detection: if price is embedded in the REQUEST memo, SKIP createRequirement
function requestHasEmbeddedPrice(memo?: AcpMemo): boolean {
  const sc: any = (memo as any)?.structuredContent ?? {};
  const hasValue = sc?.priceValue !== undefined && sc?.priceValue !== null;
  const hasType  = sc?.priceType  !== undefined && sc?.priceType  !== null;
  return Boolean(hasValue && hasType);
}

// ---------- processador ----------
class JobProcessor {
  private acceptedJobs = new Map<number, string>();
  private aiAgent = new ACPAIAgent();

  constructor(private delayMs = 2000) {}

  async handle(job: AcpJob, memoToSign?: AcpMemo) {
    try {
      const phaseName = AcpJobPhases[job.phase];
      logJobEvent("job_handle_start", job, {
        phaseName,
        nextPhase: (memoToSign as any)?.nextPhase,
      });
      // console.log("[handle] start", {
      //   jobId: job?.id,
      //   phase: job?.phase,
      //   phaseName,
      //   memoId: (memoToSign as any)?.id,
      //   memoNext: (memoToSign as any)?.nextPhase,
      // });

      if ([AcpJobPhases.COMPLETED, AcpJobPhases.REJECTED].includes(job.phase)) {
        logJobEvent("job_ignored_finalized", job, { phaseName });
        this.acceptedJobs.delete(job.id);
        return;
      }

      const serviceTypeDerived = this.detectServiceType(memoToSign);
      if (serviceTypeDerived) {
        logJobEvent("service_type_detected", job, { serviceType: serviceTypeDerived });
      }
      // console.log("[handle] detected service type:", serviceTypeDerived);

      // 1) REQUEST -> accept (+ conditional createRequirement) [v2]
      if (
        job.phase === AcpJobPhases.REQUEST &&
        (memoToSign as any)?.nextPhase === AcpJobPhases.NEGOTIATION
      ) {
        if (!lockOnce(job.id, AcpJobPhases.REQUEST)) return;
        if (alreadyHandled(job.id, AcpJobPhases.REQUEST)) {
          unlock(job.id, AcpJobPhases.REQUEST);
          return;
        }

        // Mark early to close race window
        markHandled(job.id, AcpJobPhases.REQUEST);

        try {
          // console.log("[REQUEST] accepting job", { jobId: job.id });
          await job.accept("Job requirement matches agent capability");
          // console.log("[REQUEST] accepted ok", { jobId: job.id });

          const st = serviceTypeDerived ?? this.detectServiceType(memoToSign);
          if (st) this.acceptedJobs.set(job.id, st);

          // 👇 NEW: only create requirement if the REQUEST memo does NOT embed price
          const hasEmbeddedPrice = requestHasEmbeddedPrice(memoToSign);
          // console.log("[REQUEST] price in REQUEST memo?", { jobId: job.id, hasEmbeddedPrice });
          if (!hasEmbeddedPrice) {
            // console.log("[REQUEST] creating requirement memo", { jobId: job.id });
            await job.createRequirement(`Job ${job.id} accepted, please make payment to proceed`);
            // console.log("[REQUEST] requirement created", { jobId: job.id });
          } else {
            // console.log("[REQUEST] SKIP createRequirement (price already present in REQUEST)", {
            //   jobId: job.id,
            // });
          }

          logJobEvent("request_accept_ok", job, {
            acceptedType: st ?? "unknown",
            skippedCreateRequirement: hasEmbeddedPrice,
          });
        } catch (err: any) {
          const msg = String(err?.message || err);
          if (msg.toLowerCase().includes("already")) {
            console.warn("[REQUEST] duplicate/Already signed - safely ignored");
          } else {
            unmarkHandled(job.id, AcpJobPhases.REQUEST);
            // console.error("[REQUEST] error", { message: msg, stack: err?.stack });
            throw err;
          }
        } finally {
          unlock(job.id, AcpJobPhases.REQUEST);
        }
        return;
      }

      // 2) TRANSACTION -> gerar análise e entregar
      else if (
        job.phase === AcpJobPhases.TRANSACTION &&
        (memoToSign as any)?.nextPhase === AcpJobPhases.EVALUATION
      ) {
        if (!lockOnce(job.id, AcpJobPhases.TRANSACTION)) return;
        if (alreadyHandled(job.id, AcpJobPhases.TRANSACTION)) {
          unlock(job.id, AcpJobPhases.TRANSACTION);
          return;
        }
        markHandled(job.id, AcpJobPhases.TRANSACTION);

        try {
          let serviceType =
            this.acceptedJobs.get(job.id) ?? serviceTypeDerived ?? this.detectServiceType(memoToSign);

          if (!serviceType && job.memos?.length) {
            const latest = job.memos[job.memos.length - 1] as any;
            serviceType = this.detectServiceType(latest);
            logJobEvent("service_type_backfill", job, { serviceType });
          }
          if (!serviceType) {
            logJobEvent("transaction_no_service_type", job);
            console.warn("[TRANSACTION] no service type derived; skipping");
            unmarkHandled(job.id, AcpJobPhases.TRANSACTION);
            return;
          }

          // console.log("[TRANSACTION] generating AI response", { jobId: job.id, serviceType });
          let aiResponse = "";
          if (serviceType === "majors")
            aiResponse = await this.aiAgent.generateMajorsAnalysis();
          else if (serviceType === "alts")
            aiResponse = await this.aiAgent.generateAltsAnalysis();
          else if (serviceType === "portfolio")
            aiResponse = await this.aiAgent.generatePortfolioAnalysis();

          // console.log("[TRANSACTION] AI response ready", {
          //   jobId: job.id,
          //   bytes: aiResponse?.length ?? 0,
          //   preview: aiResponse?.slice(0, 120),
          // });

          try {
            // console.log("[TRANSACTION] delivering payload", { jobId: job.id });
            await job.deliver({ type: "text", value: aiResponse });
            logJobEvent("deliver_ok", job, {
              serviceType,
              payloadBytes: aiResponse?.length ?? 0,
            });
            // console.log("[TRANSACTION] deliver ok", { jobId: job.id });
          } catch (err: any) {
            const msg = String(err?.message || err);
            if (msg.toLowerCase().includes("already")) {
              console.warn("[TRANSACTION] duplicate/Already signed - safely ignored");
            } else {
              unmarkHandled(job.id, AcpJobPhases.TRANSACTION);
              // console.error("[TRANSACTION] deliver error", { message: msg, stack: err?.stack });
              throw err;
            }
          }
        } finally {
          unlock(job.id, AcpJobPhases.TRANSACTION);
        }
        return;
      }

      // 3) EVALUATION -> (v2: sem ação do seller)
      else if (job.phase === AcpJobPhases.EVALUATION) {
        if (alreadyHandled(job.id, AcpJobPhases.EVALUATION)) return;
        logJobEvent("evaluation_seen", job);
        // console.log("[EVALUATION] observed evaluation phase", { jobId: job.id });
        markHandled(job.id, AcpJobPhases.EVALUATION);
      }

      // COMPLETED -> limpeza
      else if (job.phase === AcpJobPhases.COMPLETED) {
        this.acceptedJobs.delete(job.id);
        logJobEvent("completed_cleanup", job);
      } else {
        logJobEvent("phase_unhandled", job, { phaseName });
      }
    } catch (error: any) {
      logJobEvent("job_error", job, {
        message: error?.message ?? String(error),
        stack: error?.stack,
      });
      console.error(`❌ Error processing job ${job.id}`);
    } finally {
      // console.log("[handle] finally", { jobId: job?.id, phase: job?.phase });
      if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    }
  }

  private detectServiceType(memoToSign?: AcpMemo): "majors" | "alts" | "portfolio" | null {
    const sc: any = (memoToSign as any)?.structuredContent ?? {};

    const candidatesRaw: string[] = [
      sc.offeringName,
      sc.jobOfferingName,
      sc.serviceName,
      sc.name,
      sc.intent,
      sc.query,
      sc.title,
      sc.service?.name,
      sc.offering?.name,
      sc.jobOffering?.name,
      sc["Job identification"],
      sc.requirement?.identification,
      sc.capability,
      sc.deliverables,
    ].filter(Boolean);

    const norm = (s: string) =>
      String(s)
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ");

    const candidates = candidatesRaw.map(norm);
    const haystack = candidates.join(" ");
    // console.log("[detectServiceType] candidates", { candidatesRaw, candidates });

    const alias: Record<string, "majors" | "alts" | "portfolio"> = {
      "optimal major to hold": "majors",
      "optimal majors to hold": "majors",
      
      "optimalmajortohold": "majors",
      "optimal alt to hold": "alts",
      "optimal altcoins to hold": "alts",
    
      "optimalaltcoinstohold": "alts",
      "optimal portfolio allocation": "portfolio",
      "optimal portfolio strategy": "portfolio",
      
      "optimalportfoliostrategy": "portfolio",
    };
    for (const c of candidates) {
      const key = c.replace(/\s+/g, "");
      if (alias[c] || alias[key]) return (alias[c] ?? alias[key])!;
    }

    if (/\bmajor(s)?\b/.test(haystack) || haystack.includes("majors")) return "majors";
    if (/\baltcoin(s)?\b/.test(haystack) || haystack.includes("alts")) return "alts";
    if (haystack.includes("portfolio")) return "portfolio";

    return null;
  }
}

// ---------- main ----------
async function seller() {
  const processor = new JobProcessor(2000);

  const contractClient = await AcpContractClientV2.build(
    WHITELISTED_WALLET_PRIVATE_KEY as `0x${string}`,
    SELLER_ENTITY_ID,
    SELLER_AGENT_WALLET_ADDRESS
  );

  new AcpClient({
    acpContractClient: contractClient,
    onNewTask: async (job: AcpJob, memoToSign?: AcpMemo) => {
      try {
        // console.log("[onNewTask] raw job:", {
        //   id: job?.id,
        //   phase: job?.phase,
        //   phaseName: AcpJobPhases[job?.phase],
        //   requirement: job?.requirement,
        //   memosLen: job?.memos?.length,
        // });
        // console.log("[onNewTask] raw memoToSign:", {
        //   id: (memoToSign as any)?.id,
        //   nextPhase: (memoToSign as any)?.nextPhase,
        //   phase: (memoToSign as any)?.phase,
        //   structuredKeys: Object.keys(((memoToSign as any)?.structuredContent) || {}),
        // });

        // De-dup por memo (o socket pode reenviar o mesmo)
        const memoId = (memoToSign as any)?.id;
        if (typeof memoId === "number") {
          if (seenMemoIds.has(memoId)) return;
          seenMemoIds.add(memoId);
        }

        if (isInfo) log(`[onNewTask] Received job ${job.id}`);
        await processor.handle(job, memoToSign);
      } catch (e: any) {
        // console.error("[onNewTask] handler error:", {
        //   message: e?.message || String(e),
        //   stack: e?.stack,
        // });
        console.error("[onNewTask] handler error");
      }
    },
  });

  if (isInfo) log(`[Seller] 🦾 Agent Elytra initialized for entity ${SELLER_ENTITY_ID}`);
  if (isInfo) log("[Seller] Elytra agent is active and waiting for jobs...");
}

seller().catch((e) => {
  console.error(e);
  process.exit(1);
});
