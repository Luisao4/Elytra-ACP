import os
import requests
import json
from dotenv import load_dotenv
from reicore_sdk import ReiCoreSdk

load_dotenv()

# API Configuration
API_KEY = os.getenv("DASHBOARD_API_KEY")
BASE_URL = "https://elytra-dashboard-git-fe-f976bf-michal-artur-marciniaks-projects.vercel.app/api/acp"

# Initialize the SDK with your Reigent Secret key
secret_key = os.getenv("AI_AGENT")
if not secret_key:
    raise ValueError("AI_AGENT not found in .env file")

rei_agent = ReiCoreSdk(secret_key)
agent = rei_agent.get_agent()

def fetch_endpoint_data(endpoint_type):
    """Fetch data from the ACP API endpoint"""
    try:
        print(f"Fetching {endpoint_type} data...")
        response = requests.get(f"{BASE_URL}?type={endpoint_type}", 
                              headers={"x-api-key": API_KEY})
        
        if response.status_code == 200:
            return response.json()
        else:
            print(f"Error fetching {endpoint_type}: {response.status_code}")
            return None
    except Exception as e:
        print(f"Error fetching {endpoint_type}: {e}")
        return None

# Fetch data from both endpoints
print("🚀 Fetching ACP API data...")
majors_data = fetch_endpoint_data("majors")
alts_data = fetch_endpoint_data("alts")

# Prepare the content for the AI agent
content = f"""
Please analyze the following cryptocurrency market data from the ACP (Asset Class Performance) system:

MAJORS DATA:
{json.dumps(majors_data, indent=2) if majors_data else "No majors data available"}

ALTS DATA:
{json.dumps(alts_data, indent=2) if alts_data else "No alts data available"}

Please provide insights on:
1. Current market conditions and regime
2. Recommended allocations and positions
3. Key ratios and their implications
4. Risk assessment and market momentum
5. Any notable patterns or opportunities
"""

message = {
    "messages": [
        {
            "role": "user",
            "content": content
        }
    ],
    "tools": []
}

try:
    response = rei_agent.chat.completion(message)
    print("Chat Completion:", response)
    
    # Extract and print just the text content
    if response and 'choices' in response and len(response['choices']) > 0:
        content = response['choices'][0]['message']['content']
        print("\n" + "="*50)
        print("EXTRACTED RESPONSE:")
        print("="*50)
        print(content)
        print("="*50)
    else:
        print("No content found in response")
        
except Exception as e:
    print(f"An error occurred during the API call: {e}")