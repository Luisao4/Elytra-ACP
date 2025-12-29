// AI Agent for ACP Market Analysis - Sends data to Rei agent
import { config } from "dotenv";
config();

const DASHBOARD_API_KEY = process.env.DASHBOARD_API_KEY || "";
const BASE_URL = "https://dashboard.elytra.world/api/acp";

export class ACPAIAgent {
  private apiKey: string;
  private baseUrl: string;

  constructor() {
    this.apiKey = DASHBOARD_API_KEY || "";
    this.baseUrl = BASE_URL;
  }

  // -------------------------------
  // ✅ FETCH ENDPOINT DATA
  // -------------------------------
  async fetchEndpointData(endpointType: string) {
    try {
      console.log(`📡 Fetching ${endpointType} data...`);

      if (!this.apiKey) {
        console.log(
          `❌ Error: DASHBOARD_API_KEY not found in environment variables`
        );
        return null;
      }

      if (!this.baseUrl) {
        console.log(`❌ Error: BASE_URL not configured`);
        return null;
      }

      const response = await fetch(`${this.baseUrl}?type=${endpointType}`, {
        headers: {
          "x-api-key": this.apiKey,
          "Content-Type": "application/json",
        },
      });

      if (response.status === 200) {
        return await response.json();
      } else {
        console.log(`❌ Error fetching ${endpointType}: ${response.status}`);
        const errorText = await response.text();
        console.log(`Error details: ${errorText}`);
        return null;
      }
    } catch (error) {
      console.log(`❌ Error fetching ${endpointType}:`, error);
      return null;
    }
  }

  // -------------------------------
  // 🔵 FULL PORTFOLIO ANALYSIS
  // -------------------------------
  async generatePortfolioAnalysis(): Promise<string> {
    console.log("🚀 Fetching ACP API data for PORTFOLIO analysis...");

    const majorsData = await this.fetchEndpointData("majors");
    const altsData = await this.fetchEndpointData("alts");

    return await this.sendToReiAgent("portfolio", majorsData, altsData);
  }

  // -------------------------------
  // 🟢 MAJOR-ONLY ANALYSIS
  // -------------------------------
  async generateMajorsAnalysis(): Promise<string> {
    console.log("🚀 Fetching ACP API data for MAJORS analysis...");

    const majorsData = await this.fetchEndpointData("majors");

    return await this.sendToReiAgent("majors", majorsData, null);
  }

  // -------------------------------
  // 🟣 ALTS-ONLY ANALYSIS
  // -------------------------------
  async generateAltsAnalysis(): Promise<string> {
    console.log("🚀 Fetching ACP API data for ALTS analysis...");

    const altsData = await this.fetchEndpointData("alts");

    return await this.sendToReiAgent("alts", null, altsData);
  }

  // -------------------------------
// 🤖 SEND DATA TO REI AGENT
// -------------------------------
private async sendToReiAgent(
  mode: "majors" | "alts" | "portfolio",
  majorsData: any,
  altsData: any
): Promise<string> {
  try {
    // 🔑 escolher a secret key certa consoante o modo
    let secretKey: string | undefined;

    if (mode === "majors") {
      secretKey = process.env.MAJORS_AI_AGENT;
    } else if (mode === "alts") {
      secretKey = process.env.ALTS_AI_AGENT;
    } else if (mode === "portfolio") {
      secretKey = process.env.PORTFOLIO_AI_AGENT;
    }

    // fallback só se MESMO nao houver nada (dev / debug)
    if (!secretKey) {
      secretKey =
        process.env.AI_AGENT ||
        "8a24796d933473ecc3de538b255daeb1084528b20daf43ba8c888902ce0d891c";
    }

    if (!secretKey) {
      throw new Error("No Rei agent secret key found for this mode");
    }

    let content = "";

    if (mode === "majors") {
      // Majors Unit -> só JSON de majors
      content = JSON.stringify(majorsData ?? {}, null, 2);
    } else if (mode === "alts") {
      // Alts Unit -> só JSON de alts
      content = JSON.stringify(altsData ?? {}, null, 2);
    } else {
      // Portfolio Unit -> JSON combinado (majors + alts)
      const payload = {
        majors: majorsData ?? null,
        alts: altsData ?? null,
      };
      content = JSON.stringify(payload, null, 2);
    }

    const message = {
      messages: [{ role: "user", content }],
      tools: [],
    };

    if (!process.env.REI_BASE_URL) {
      process.env.REI_BASE_URL = "https://api.reilabs.org";
    }

    const ReiCoreSdk = require("reicore-sdk");
    const reiAgent = new ReiCoreSdk({ agentSecretKey: secretKey });

    const response = await reiAgent.chatCompletion(message);

    if (response && "choices" in response && response.choices.length > 0) {
      //console.log("Rei agent response:", response.choices[0].message.content);
      return response.choices[0].message.content;
    } else {
      return "No content found in Rei agent response.";
    }
  } catch (error) {
    console.error("❌ Error calling Rei agent:", error);
    return "Error: Could not get analysis from Rei agent. Please try again.";
  }
}

}

// -------------------------------
// 🧪 Standalone test mode
// -------------------------------
if (require.main === module) {
  const agent = new ACPAIAgent();
  agent.generatePortfolioAnalysis().catch(console.error);
}
