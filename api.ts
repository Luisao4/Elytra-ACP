// ACP API data fetcher and AI agent integration
// Dashboard link: https://elytra-dashboard-git-fe-f976bf-michal-artur-marciniaks-projects.vercel.app

const API_KEY = process.env.DASHBOARD_API_KEY || "";
const BASE_URL = 'https://elytra-dashboard-git-fe-f976bf-michal-artur-marciniaks-projects.vercel.app/api/acp';

async function fetchEndpointData(type: string) {
  try {
    console.log(`📡 Fetching ${type.toUpperCase()} data...`);
    
    const response = await fetch(`${BASE_URL}?type=${type}`, {
      method: 'GET',
      headers: {
        'x-api-key': API_KEY,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      console.error(`❌ Error fetching ${type}: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();
    console.log(`✅ ${type.toUpperCase()} data fetched successfully`);
    return data;
    
  } catch (error) {
    console.error(`❌ Error fetching ${type}:`, error);
    return null;
  }
}

async function sendToAIAgent(majorsData: any, altsData: any) {
  try {
    console.log('🤖 Sending data to AI agent...');
    
    const content = `
Please analyze the following cryptocurrency market data from the ACP (Asset Class Performance) system:

MAJORS DATA:
${JSON.stringify(majorsData, null, 2)}

ALTS DATA:
${JSON.stringify(altsData, null, 2)}

Please provide insights on:
1. Current market conditions and regime
2. Recommended allocations and positions
3. Key ratios and their implications
4. Risk assessment and market momentum
5. Any notable patterns or opportunities
`;

    // Here you would integrate with your AI agent
    // For now, we'll just log the formatted content
    console.log('\n' + '='.repeat(60));
    console.log('📋 AI AGENT PROMPT:');
    console.log('='.repeat(60));
    console.log(content);
    console.log('='.repeat(60));
    
    // TODO: Replace this with actual AI agent API call
    console.log('\n🤖 AI Agent would analyze this data and provide insights...');
    
  } catch (error) {
    console.error('❌ Error sending to AI agent:', error);
  }
}

async function runAnalysis() {
  console.log('🚀 Starting ACP Market Analysis...');
  console.log(`🔑 API Key: ${API_KEY.substring(0, 10)}...`);
  
  // Fetch data from both endpoints
  const majorsData = await fetchEndpointData('majors');
  const altsData = await fetchEndpointData('alts');
  
  // Send to AI agent for analysis
  if (majorsData || altsData) {
    await sendToAIAgent(majorsData, altsData);
  } else {
    console.log('❌ No data available for analysis');
  }
  
  console.log('\n✅ Analysis completed!');
}

// Run the analysis
runAnalysis();