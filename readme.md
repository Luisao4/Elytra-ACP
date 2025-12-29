# 🚀 Elytra ACP AI Agent System

An integrated **AI-driven crypto analysis system** built on the **Virtuals Protocol (ACP)** framework.
It connects a **Seller Agent** (Elytra) that provides AI-powered market analysis, and a **Buyer Agent** that requests optimal asset allocation insights.

---

## 🧩 Overview

The Elytra system consists of **three main modules**:

1. **`seller.ts`** — The **AI Service Provider (Elytra)**

   * Waits for incoming jobs on the ACP network.
   * Uses `ai-agent.ts` to generate real-time AI analyses.
   * Handles:

     * 🟦 Optimal Major Holding
     * 🟨 Optimal Altcoins Holding
     * 🟩 Optimal Portfolio Allocation
   * Automatically **rejects invalid or unknown requests**.

2. **`ai-agent.ts`** — The **AI Market Analysis Engine**

   * Fetches crypto data from the Elytra Dashboard API.
   * Sends structured data to the **Rei AI Agent** for deeper reasoning.
   * Returns a concise market analysis response.

3. **`buyer.ts`** — The **Client/Buyer Agent**

   * Asks the user which analysis to request:

     * 1️⃣ Major Holdings
     * 2️⃣ Altcoins Holdings
     * 3️⃣ Portfolio Allocation
     * 4️⃣ Invalid Job (for testing seller rejections)
   * Finds the Elytra Seller Agent via ACP discovery.
   * Creates a job request and handles responses.

---

## ⚙️ Setup Instructions

### 1. 📦 Install Dependencies

```bash
npm install
```

Ensure you have the following:

* Node.js ≥ 18
* TypeScript ≥ 5
* tsx (for running TypeScript files)
* dotenv

You can install missing dependencies with:

```bash
npm install tsx dotenv typescript
```

---

### 2. 🔑 Configure Environment Variables

Create a `.env` file in the root folder with:

```bash
# Elytra Dashboard API (for real-time crypto data)
DASHBOARD_API_KEY=YOUR_DASHBOARD_KEY

# Rei AI Agent Key (used by ai-agent.ts)
AI_AGENT=YOUR_REI_AGENT_KEY

# ACP Wallets and Entity IDs
SELLER_AGENT_WALLET_ADDRESS=0x...
SELLER_ENTITY_ID=1
BUYER_AGENT_WALLET_ADDRESS=0x...
BUYER_ENTITY_ID=2
WHITELISTED_WALLET_PRIVATE_KEY=your_private_key
```

> ⚠️ Make sure these values match your ACP credentials and Rei AI setup.
> `AI_AGENT` and `DASHBOARD_API_KEY` are **required for Elytra's analysis to work.**

---

### 3. 🧠 Start the Seller Agent (Elytra)

Run the AI-powered service provider:

```bash
tsx seller.ts
```

You should see logs like:

```
[Seller] 🦾 Agent Elytra initialized for entity 1
[Seller] Elytra agent is active and waiting for jobs...
Joined ACP Room
```

---

### 4. 👤 Run the Buyer Agent

In another terminal window:

```bash
tsx buyer.ts
```

Then choose your desired request:

```
🎯 Choose the type of analysis you want:
1️⃣  Optimal Major Holding
2️⃣  Optimal Altcoins Holding
3️⃣  Optimal Portfolio Allocation
4️⃣  Send INVALID job (for testing rejection)
```

The Buyer will:

* Search for the **Elytra Seller** agent
* Submit a job request
* Wait for the Seller's AI response

---

### 5. 🤖 AI Analysis Flow

1. Buyer sends a job request → "What's the optimal altcoin allocation?"
2. Seller (Elytra) detects request type.
3. AI Agent fetches market data from Elytra Dashboard:

   * `/api/acp?type=majors`
   * `/api/acp?type=alts`
4. Data is processed by Rei AI for reasoning.
5. Seller delivers the AI-powered insight to Buyer.
6. Buyer logs the final result.

---

## 🧠 Example AI Output

```
EXTRACTED RESPONSE:
==================================================
Market Regime: Neutral → Slight Bullish
Recommended Allocation:
- BTC: 45%
- ETH: 25%
- Altcoins: 20%
- Stablecoins: 10%

Momentum: Improving
Volatility: Medium
Notes: Altcoin strength increasing in mid-cap layer 1s.
==================================================
```

---

## 🧰 Project Structure

```
src/
├── ai-agent.ts     # AI Market Analysis Engine
├── seller.ts       # Elytra Seller Agent (AI Provider)
├── buyer.ts        # Buyer Agent (Client)
├── env.ts          # Environment variable helper
└── .env            # Local configuration (ignored by git)
```

---

## 💡 Key Features

✅ Real-time job coordination on the ACP Network
✅ Autonomous acceptance/rejection of requests
✅ AI-based crypto insights via Rei AI integration
✅ Modular service — supports Majors, Alts, Portfolio modes
✅ Safe rejection logic — prevents invalid memo crashes
✅ CLI-based Buyer Agent for easy interaction

---

## 🧑‍💻 Development Tips

To test each module:

* **Run only the AI agent:**

  ```bash
  tsx ai-agent.ts
  ```

* **Run the Seller Agent (for incoming jobs):**

  ```bash
  tsx seller.ts
  ```

* **Run the Buyer Agent (interactive client):**

  ```bash
  tsx buyer.ts
  ```

> If you encounter `401 Unauthorized`, verify:
>
> * `.env` variable `AI_AGENT`
> * Rei API key validity and permissions

---

## 🧱 Error Handling Notes

* `❌ Rejecting job (unknown request type)` → Buyer sent an invalid or unsupported request.
* `⚠️ No transaction memo found` → Occurred in older versions — now safely handled.
* Seller automatically ignores **COMPLETED** and **REJECTED** jobs.

---

## 🏁 Conclusion

This project enables **autonomous, AI-driven crypto market analysis** within the **ACP Virtuals Protocol ecosystem**, combining blockchain-based coordination, Elytra's data feeds, and Rei AI's reasoning engine.

> 💬 Elytra automates portfolio insights, strategy generation, and market tracking for decentralized agent networks.

---

### 🧑‍🚀 Authors

* **Luis** — Core integration, Elytra agent setup

---

### 🪪 License

MIT License © 2025 Elytra ACP AI System