## Endpoint
```
GET /api/acp
```

## Authentication
All requests require an API key in the request header:
```
x-api-key: your-api-key-here
```

## Query Parameters
- `type` (required): The type of system to query
  - `"majors"`: Returns major coin selection matrix data
  - `"alts"`: Returns altcoin selection matrix data

## Request Examples

### Majors Selection Matrix
```bash
curl -X GET "http://localhost:3000/api/acp?type=majors" \
  -H "x-api-key: your-api-key-here"
```

### Altcoins Selection Matrix
```bash
curl -X GET "http://localhost:3000/api/acp?type=alts" \
  -H "x-api-key: your-api-key-here"
```

## Response Formats

### Majors Response
```json
{
  "id": 123,
  "date": "2025-01-15",
  "currentPosition": "BTC",
  "strength": 0.75,
  "marketRegime": "Trending",
  "marketMomentum": "Positive",
  "dominantAsset": "BTC",
  "ratios": {
    "ethBtc": 1.25,
    "btcSol": 0.85,
    "ethSol": 1.05
  }
}
```

### Altcoins Response
```json
{
  "positions": [
    {
      "id": 456,
      "date": "2025-01-15",
      "allocation": 0.15,
      "name": "SOL",
      "score": 85.5,
      "rank": 1,
      "alpha": 0.12,
      "beta": 0.95,
      "dominance": 0.08,
      "ratios": {
        "btc": "SOL",
        "eth": "SOL"
      },
      "marketRegime": "Trending",
      "marketMomentum": "Positive",
      "zscore": 2.1,
      "sharpe": 1.8,
      "omega": 1.3
    }
  ]
}
```

## Field Descriptions

### Majors Fields
- `id`: Unique identifier for the matrix entry
- `date`: Date of the matrix calculation (YYYY-MM-DD)
- `currentPosition`: Currently recommended position (e.g., "BTC")
- `strength`: Strength of the market signal (0-1)
- `marketRegime`: Either "Trending" or "Mean Reverting"
- `marketMomentum`: Either "Positive" or "Negative"
- `dominantAsset`: The dominant asset in the current regime
- `ratios`: Key cryptocurrency ratios
  - `ethBtc`: ETH/BTC ratio
  - `btcSol`: BTC/SOL ratio
  - `ethSol`: ETH/SOL ratio

### Altcoins Fields
- `id`: Unique identifier for the position
- `date`: Date of the ranking (YYYY-MM-DD)
- `allocation`: Recommended allocation percentage
- `name`: Asset name/symbol
- `score`: Final composite score
- `rank`: Alpha rank position
- `alpha`: Alpha coefficient
- `beta`: Beta coefficient
- `dominance`: Market dominance score
- `ratios`: Asset comparison ratios
- `marketRegime`: Either "Trending" or "Mean Reverting"
- `marketMomentum`: Either "Positive" or "Negative"
- `zscore`: Statistical z-score
- `sharpe`: Sharpe ratio
- `omega`: Omega ratio

## Error Responses

### Missing API Key
```json
{
  "error": "API key is required!",
  "status": 400
}
```

### Invalid API Key
```json
{
  "error": "Invalid API key!",
  "status": 400
}
```

### Missing Type Parameter
```json
{
  "error": "System type is required!",
  "status": 400
}
```

### No Data Found
```json
{
  "error": "No latest entry found!",
  "status": 400
}
```

### Invalid System Type
```json
{
  "error": "Invalid system type!",
  "status": 400
}
```

## Usage Notes
- Always include the `x-api-key` header with your valid API key
- The endpoint returns the latest available data based on the most recent date
- For altcoins, only positions with allocation > 0 are returned
- Altcoin positions are ordered by final score (descending)
- Market regime and momentum are derived from underlying data calculations
