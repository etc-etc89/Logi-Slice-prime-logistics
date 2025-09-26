import os
import json
from typing import Dict, List, Any, Optional
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from dotenv import load_dotenv
import requests
import google.generativeai as genai
from datetime import datetime

# Load environment variables from .env file
load_dotenv(dotenv_path="./.env")

# Get environment variables
GOOGLE_GEMINI_API_KEY = os.getenv("GOOGLE_GEMINI_API_KEY", "dummy-google-gemini-api-key")
NODEJS_BACKEND_URL = os.getenv("NODEJS_BACKEND_URL", "http://localhost:5001")

# Configure Gemini API
genai.configure(api_key=GOOGLE_GEMINI_API_KEY)

# Setup Gemini model
model = genai.GenerativeModel('gemini-1.5-pro-latest')

# Create FastAPI app
app = FastAPI(title="Logi-Slice Prime Python Backend")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, restrict to specific origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Import simulator
from simulator import IoTSimulator

# Create global simulator instances dictionary
simulators = {}

# ----- Models -----

class SimulationStart(BaseModel):
    shipmentId: str
    route: List[List[float]]
    requiredTemperature: float
    sliceId: str

class SimulationStop(BaseModel):
    shipmentId: str

class AlertData(BaseModel):
    event: str
    shipmentId: str
    location: Optional[List[float]] = None
    temperature: Optional[float] = None
    timestamp: str = Field(default_factory=lambda: datetime.now().isoformat())

class ProcessedAlert(BaseModel):
    message: str
    raw: Dict[str, Any]

class RouteRiskData(BaseModel):
    route: List[List[float]]
    departureTime: str
    checkpoints: List[List[float]]
    estimatedTimes: List[str]
    densityResults: List[Dict[str, Any]]

class RouteRiskResponse(BaseModel):
    riskScore: int
    riskLevel: str
    adjustedEta: str
    confidence: int
    hotspots: List[Dict[str, Any]]

class SecurityAlertData(BaseModel):
    simSwapDetected: bool
    deviceSwapDetected: Optional[bool] = False
    shipmentDetails: Dict[str, Any]

class SecurityAlertResponse(BaseModel):
    message: str
    timestamp: str = Field(default_factory=lambda: datetime.now().isoformat())
    severity: str
    recommendations: List[str]

class OfflineEventData(BaseModel):
    deviceId: str
    phoneNumber: str
    timestamp: str
    shipmentId: str
    shipmentName: str
    cargo: str
    lastKnownLocation: Dict[str, Any]
    congestionLevel: str

class OfflineEventResponse(BaseModel):
    recommendedAlertLevel: str
    message: str
    confidence: str
    factors: Dict[str, Any]

# ----- Routes -----

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "ok", "service": "logi-slice-prime-python"}

@app.post("/api/simulator/start")
async def start_simulation(data: SimulationStart, background_tasks: BackgroundTasks):
    """Start an IoT device simulation for a shipment"""
    if data.shipmentId in simulators:
        return {"status": "already_running", "message": f"Simulation for shipment {data.shipmentId} is already running"}
    
    # Create a new simulator instance
    simulator = IoTSimulator(
        shipment_id=data.shipmentId,
        route=data.route,
        required_temperature=data.requiredTemperature,
        slice_id=data.sliceId,
        webhook_url=f"{NODEJS_BACKEND_URL}/webhook/telemetry"
    )
    
    # Store the simulator
    simulators[data.shipmentId] = simulator
    
    # Start simulation in background
    background_tasks.add_task(simulator.start)
    
    return {"status": "started", "message": f"Simulation started for shipment {data.shipmentId}"}

@app.post("/api/simulator/stop")
async def stop_simulation(data: SimulationStop):
    """Stop an IoT device simulation for a shipment"""
    if data.shipmentId not in simulators:
        return {"status": "not_running", "message": f"No simulation running for shipment {data.shipmentId}"}
    
    # Stop the simulator
    simulator = simulators[data.shipmentId]
    simulator.stop()
    
    # Remove from dictionary
    del simulators[data.shipmentId]
    
    return {"status": "stopped", "message": f"Simulation stopped for shipment {data.shipmentId}"}

@app.post("/api/alerts/process", response_model=ProcessedAlert)
async def process_alert(alert_data: AlertData):
    """Process alert data using Google Gemini API"""
    try:
        # Format the alert information for Gemini
        location_str = "unknown location"
        if alert_data.location:
            # Try to get a human-readable location (in a real app, we'd use reverse geocoding)
            location_str = f"coordinates [{alert_data.location[0]:.4f}, {alert_data.location[1]:.4f}]"
        
        temp_str = "unknown temperature"
        if alert_data.temperature is not None:
            temp_str = f"{alert_data.temperature}°C"
        
        # Create prompt for Gemini
        prompt = f"""
        Generate a concise, human-readable alert for a logistics manager.
        
        Event: {alert_data.event}
        Shipment ID: #{alert_data.shipmentId}
        Last known location: {location_str}
        Last temperature: {temp_str}
        
        Format the alert to be clear, actionable, and professional.
        Start with an emoji that represents the severity of the issue.
        Keep it under 200 characters.
        """
        
        # Call Gemini API
        response = model.generate_content(prompt)
        
        # Extract the alert message
        alert_message = response.text.strip()
        
        # Return processed alert
        return ProcessedAlert(
            message=alert_message,
            raw=alert_data.dict()
        )
    
    except Exception as e:
        # In case of error, generate a fallback message
        print(f"Error calling Gemini API: {e}")
        return ProcessedAlert(
            message=f"⚠️ Alert: Shipment #{alert_data.shipmentId} has experienced an {alert_data.event} event. Please check the shipment status.",
            raw=alert_data.dict()
        )

@app.post("/api/routes/analyze-risk", response_model=RouteRiskResponse)
async def analyze_route_risk(route_data: RouteRiskData):
    """Analyze route risk using Gemini and ML models"""
    try:
        # Extract key information from the route data
        checkpoints = len(route_data.checkpoints)
        density_levels = [result.get('congestionLevel', 'MEDIUM') for result in route_data.densityResults]
        
        # Count high density areas
        high_density_areas = sum(1 for level in density_levels if level in ['HIGH', 'VERY_HIGH'])
        
        # Create prompt for Gemini risk analysis
        prompt = f"""
        As an advanced ML route risk analyzer, analyze this logistics route and provide a detailed risk assessment:
        
        Route details:
        - Total checkpoints: {checkpoints}
        - Departure time: {route_data.departureTime}
        - Population density levels along route: {', '.join(density_levels)}
        
        Identify key risk factors and provide:
        1. A risk score from 0-100
        2. Risk level (LOW, MEDIUM, HIGH, or VERY_HIGH)
        3. 1-3 specific risk hotspots with coordinates and reasons
        4. Adjusted ETA taking risks into account
        5. Confidence level of this analysis (0-100)
        
        Format response in JSON with these exact keys:
        {{
            "riskScore": <integer 0-100>,
            "riskLevel": "<risk level>",
            "hotspots": [
                {{
                    "location": [<lat>, <lon>],
                    "riskFactor": <integer 0-100>,
                    "reason": "<specific reason for this hotspot>"
                }}
            ],
            "adjustedEta": "<ISO datetime string>",
            "confidence": <integer 0-100>
        }}
        """
        
        # Call Gemini API
        response = model.generate_content(prompt)
        
        # Parse the JSON response
        gemini_response = json.loads(response.text.strip())
        
        # Validate and construct the response
        risk_score = gemini_response.get("riskScore", 50)
        risk_level = gemini_response.get("riskLevel", "MEDIUM")
        hotspots = gemini_response.get("hotspots", [])
        confidence = gemini_response.get("confidence", 80)
        
        # Calculate adjusted ETA if not provided or invalid
        adjusted_eta = gemini_response.get("adjustedEta")
        if not adjusted_eta:
            # Base ETA: 2 hours after departure
            base_eta_time = datetime.fromisoformat(route_data.departureTime.replace("Z", "+00:00"))
            # Add delay based on risk (higher risk = more delay)
            delay_minutes = (risk_score / 100) * 30  # Up to 30 minutes delay
            adjusted_eta = (base_eta_time + timedelta(minutes=delay_minutes)).isoformat()
        
        return RouteRiskResponse(
            riskScore=risk_score,
            riskLevel=risk_level,
            hotspots=hotspots,
            adjustedEta=adjusted_eta,
            confidence=confidence
        )
        
    except Exception as e:
        print(f"Error analyzing route risk: {e}")
        
        # Fallback response with mock data
        base_time = datetime.fromisoformat(route_data.departureTime.replace("Z", "+00:00"))
        mock_adjusted_eta = (base_time + timedelta(hours=2, minutes=15)).isoformat()
        
        # Generate a mock risk hotspot using one of the checkpoints
        mock_hotspot = {
            "location": route_data.checkpoints[1],  # Use the middle checkpoint
            "riskFactor": 75,
            "reason": "Historical traffic congestion"
        }
        
        return RouteRiskResponse(
            riskScore=65,
            riskLevel="MEDIUM",
            hotspots=[mock_hotspot],
            adjustedEta=mock_adjusted_eta,
            confidence=85
        )

@app.post("/api/security/generate-alert", response_model=SecurityAlertResponse)
async def generate_security_alert(security_data: SecurityAlertData):
    """Generate a security alert using Gemini"""
    try:
        # Extract key information
        sim_swapped = security_data.simSwapDetected
        device_swapped = security_data.deviceSwapDetected
        shipment_details = security_data.shipmentDetails
        
        # Create prompt for Gemini
        security_event = "SIM card swap" if sim_swapped else "device swap" if device_swapped else "unusual activity"
        severity = "CRITICAL" if sim_swapped else "HIGH" if device_swapped else "MEDIUM"
        
        prompt = f"""
        Generate a detailed security alert for a logistics manager about a potential security breach.
        
        Security event: {security_event} detected
        Shipment ID: {shipment_details.get('id')}
        Cargo: {shipment_details.get('cargo')}
        Current status: {shipment_details.get('status')}
        Severity: {severity}
        
        The alert should:
        1. Start with "⚠️ SECURITY ALERT: " followed by a concise description
        2. Explain the security implications of this specific event
        3. Be clear, urgent, and professional
        4. Include specific cargo details in the alert
        
        Also provide 4 recommendations as a JSON array with the key "recommendations".
        
        Format the full response as:
        {{
            "message": "<complete alert text>",
            "recommendations": ["<recommendation 1>", "<recommendation 2>", "<recommendation 3>", "<recommendation 4>"]
        }}
        """
        
        # Call Gemini API
        response = model.generate_content(prompt)
        
        # Parse the JSON response
        gemini_response = json.loads(response.text.strip())
        
        return SecurityAlertResponse(
            message=gemini_response.get("message"),
            severity=severity,
            recommendations=gemini_response.get("recommendations", [
                "Contact driver through secondary channel",
                "Request visual confirmation of cargo",
                "Verify driver identity through security questions",
                "Alert nearest security team if confirmation fails"
            ])
        )
        
    except Exception as e:
        print(f"Error generating security alert: {e}")
        
        # Generate a fallback security alert
        if security_data.simSwapDetected:
            message = f"⚠️ SECURITY ALERT: SIM card swap detected for shipment {security_data.shipmentDetails.get('id')}! This is a high-severity security event that may indicate shipment compromise. The tracking device for cargo \"{security_data.shipmentDetails.get('cargo')}\" has had its SIM card replaced. Immediate verification required."
            severity = "CRITICAL"
        elif security_data.deviceSwapDetected:
            message = f"⚠️ SECURITY ALERT: Device swap detected for shipment {security_data.shipmentDetails.get('id')}! The tracking device for cargo \"{security_data.shipmentDetails.get('cargo')}\" has been changed. This may indicate a security breach."
            severity = "HIGH"
        else:
            message = f"⚠️ SECURITY NOTICE: Unusual activity detected for shipment {security_data.shipmentDetails.get('id')} carrying \"{security_data.shipmentDetails.get('cargo')}\". Recommend driver verification."
            severity = "MEDIUM"
        
        recommendations = [
            "Contact driver through secondary channel",
            "Request visual confirmation of cargo",
            "Verify driver identity through security questions",
            "Alert nearest security team if confirmation fails"
        ]
        
        return SecurityAlertResponse(
            message=message,
            severity=severity,
            recommendations=recommendations
        )

@app.post("/api/alerts/triage-offline", response_model=OfflineEventResponse)
async def triage_offline_event(event_data: OfflineEventData):
    """Triage device offline events using Gemini"""
    try:
        # Extract key information
        device_id = event_data.deviceId
        phone_number = event_data.phoneNumber
        shipment_id = event_data.shipmentId
        shipment_name = event_data.shipmentName
        cargo = event_data.cargo
        congestion_level = event_data.congestionLevel
        
        # Create prompt for Gemini
        prompt = f"""
        As an intelligent alert triage system, analyze this device offline event and determine the appropriate alert level.
        
        Event details:
        - Device ID: {device_id}
        - Phone number: {phone_number}
        - Shipment ID: {shipment_id}
        - Shipment name: {shipment_name}
        - Cargo: {cargo}
        - Network congestion level at location: {congestion_level}
        
        Based on this information, especially the network congestion level:
        1. Determine if this is likely a network issue or a security concern
        2. Assign an alert level: WARNING (likely network issue) or CRITICAL (potential security issue)
        3. Generate a detailed message explaining the situation and recommended actions
        4. Identify key factors affecting this decision
        
        Format response in JSON with these exact keys:
        {{
            "recommendedAlertLevel": "<WARNING or CRITICAL>",
            "message": "<detailed explanation and recommendations>",
            "confidence": "<confidence percentage with % symbol>",
            "factors": {{
                "congestionImpact": "<MINIMAL, MODERATE or SIGNIFICANT>",
                "historicalPattern": "<CONSISTENT or ANOMALOUS>",
                "securityRisk": "<NORMAL or ELEVATED>"
            }}
        }}
        """
        
        # Call Gemini API
        response = model.generate_content(prompt)
        
        # Parse the JSON response
        gemini_response = json.loads(response.text.strip())
        
        return OfflineEventResponse(
            recommendedAlertLevel=gemini_response.get("recommendedAlertLevel", "WARNING"),
            message=gemini_response.get("message", f"Device {device_id} is offline. Check status."),
            confidence=gemini_response.get("confidence", "85%"),
            factors=gemini_response.get("factors", {
                "congestionImpact": "MODERATE",
                "historicalPattern": "CONSISTENT",
                "securityRisk": "NORMAL"
            })
        )
        
    except Exception as e:
        print(f"Error triaging offline event: {e}")
        
        # Generate a fallback response based on congestion level
        if event_data.congestionLevel == "HIGH" or event_data.congestionLevel == "VERY_HIGH":
            alert_level = "WARNING"
            message = f"Device {event_data.deviceId} ({event_data.phoneNumber}) for shipment {event_data.shipmentName} has gone offline, but this is likely due to the HIGH network congestion in the area. Current cargo: \"{event_data.cargo}\". Recommend monitoring for 15 minutes before escalating."
        else:
            alert_level = "CRITICAL"
            message = f"ATTENTION REQUIRED: Device {event_data.deviceId} ({event_data.phoneNumber}) for shipment {event_data.shipmentName} has gone offline in an area with {event_data.congestionLevel} network congestion. This suggests a device failure or potential security event. Current cargo: \"{event_data.cargo}\". Immediate action required."
        
        return OfflineEventResponse(
            recommendedAlertLevel=alert_level,
            message=message,
            confidence="75%",
            factors={
                "congestionImpact": "SIGNIFICANT" if event_data.congestionLevel in ["HIGH", "VERY_HIGH"] else "MINIMAL",
                "historicalPattern": "CONSISTENT",
                "securityRisk": "NORMAL" if event_data.congestionLevel in ["HIGH", "VERY_HIGH"] else "ELEVATED"
            }
        )

# Fix missing import
from datetime import datetime, timedelta

# Run the application
if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT_PYTHON", "5002"))
    uvicorn.run("app:app", host="0.0.0.0", port=port, reload=True)