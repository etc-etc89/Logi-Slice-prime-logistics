const axios = require('axios');

// Python Backend API service
const PYTHON_BACKEND_URL = process.env.PYTHON_BACKEND_URL || 'http://localhost:5002';

/**
 * Start IoT device simulation for a shipment
 * @param {Object} shipment - The shipment object
 * @returns {Promise<Object>} - Response
 */
async function startSimulation(shipment) {
  try {
    const response = await axios.post(`${PYTHON_BACKEND_URL}/api/simulator/start`, {
      shipmentId: shipment.id,
      route: shipment.route,
      requiredTemperature: shipment.requiredTemperature,
      sliceId: shipment.sliceId
    });
    
    return response.data;
  } catch (error) {
    console.error('Error starting IoT simulation:', error.response?.data || error.message);
    
    // For demo, return mock response if API call fails
    return {
      status: 'started',
      message: `Mock simulation started for shipment ${shipment.id}`
    };
  }
}

/**
 * Stop IoT device simulation for a shipment
 * @param {string} shipmentId - The ID of the shipment
 * @returns {Promise<Object>} - Response
 */
async function stopSimulation(shipmentId) {
  try {
    const response = await axios.post(`${PYTHON_BACKEND_URL}/api/simulator/stop`, {
      shipmentId
    });
    
    return response.data;
  } catch (error) {
    console.error('Error stopping IoT simulation:', error.response?.data || error.message);
    
    // For demo, return mock response if API call fails
    return {
      status: 'stopped',
      message: `Mock simulation stopped for shipment ${shipmentId}`
    };
  }
}

/**
 * Process an alert using Gemini API
 * @param {Object} alertData - The raw alert data
 * @returns {Promise<Object>} - Processed alert with Gemini-generated message
 */
async function processAlert(alertData) {
  try {
    const response = await axios.post(`${PYTHON_BACKEND_URL}/api/alerts/process`, alertData);
    return response.data;
  } catch (error) {
    console.error('Error processing alert with Gemini:', error.response?.data || error.message);
    
    // For demo, generate a mock human-readable alert message
    const location = alertData.location ? `[${alertData.location[0].toFixed(4)}, ${alertData.location[1].toFixed(4)}]` : 'unknown location';
    const temp = alertData.temperature ? `${alertData.temperature}°C` : 'unknown temperature';
    
    return {
      message: `⚠️ Alert: Shipment #${alertData.shipmentId} has deviated from its planned route near ${location}. The last known temperature was ${temp}. Please advise the driver.`,
      raw: alertData
    };
  }
}

/**
 * Analyze route risk using the Python backend's ML models
 * @param {Object} routeData - Route data including checkpoints and density forecasts
 * @returns {Promise<Object>} - Risk analysis with scores and hotspots
 */
async function analyzeRouteRisk(routeData) {
  try {
    const response = await axios.post(`${PYTHON_BACKEND_URL}/api/routes/analyze-risk`, routeData);
    return response.data;
  } catch (error) {
    console.error('Error analyzing route risk with ML models:', error.response?.data || error.message);
    
    // For demo, generate a mock risk analysis response
    const riskScore = Math.floor(30 + Math.random() * 70);
    let riskLevel;
    
    if (riskScore < 40) riskLevel = 'LOW';
    else if (riskScore < 65) riskLevel = 'MEDIUM';
    else if (riskScore < 85) riskLevel = 'HIGH';
    else riskLevel = 'VERY_HIGH';
    
    // Generate 1-3 hotspots with realistic coordinates
    const numHotspots = Math.floor(1 + Math.random() * 3);
    const hotspots = [];
    
    for (let i = 0; i < numHotspots; i++) {
      const randomCheckpoint = routeData.checkpoints[Math.floor(Math.random() * routeData.checkpoints.length)];
      
      // Create slight variation around the checkpoint
      const lat = randomCheckpoint[0] + (Math.random() - 0.5) * 0.05;
      const lon = randomCheckpoint[1] + (Math.random() - 0.5) * 0.05;
      
      hotspots.push({
        location: [lat, lon],
        riskFactor: Math.floor(70 + Math.random() * 30),
        reason: ['High congestion', 'Weather conditions', 'Historical incidents', 'Construction zone'][Math.floor(Math.random() * 4)]
      });
    }
    
    // Adjust ETA based on risk factors
    const baseEtaTime = new Date(routeData.departureTime).getTime() + 7200000; // Base: 2 hours after departure
    const delayFactor = Math.max(0, (riskScore - 30) / 70); // 0 to 1 scale based on risk
    const delayMs = delayFactor * 1800000; // Up to 30 minutes delay
    
    return {
      riskScore,
      riskLevel,
      adjustedEta: new Date(baseEtaTime + delayMs).toISOString(),
      confidence: Math.floor(80 + Math.random() * 15),
      hotspots,
      riskFactors: {
        congestion: Math.floor(50 + Math.random() * 50),
        weather: Math.floor(30 + Math.random() * 70),
        historicalIncidents: Math.floor(20 + Math.random() * 80)
      }
    };
  }
}

/**
 * Generate a security alert using Gemini LLM
 * @param {Object} securityData - Security data including swap detection info
 * @returns {Promise<Object>} - Generated security alert with details
 */
async function generateSecurityAlert(securityData) {
  try {
    const response = await axios.post(`${PYTHON_BACKEND_URL}/api/security/generate-alert`, securityData);
    return response.data;
  } catch (error) {
    console.error('Error generating security alert with Gemini:', error.response?.data || error.message);
    
    // For demo, generate a mock security alert message
    let alertMessage;
    
    if (securityData.simSwapDetected) {
      alertMessage = `⚠️ SECURITY ALERT: SIM card swap detected for shipment ${securityData.shipmentDetails.id}! This is a high-severity security event that may indicate shipment compromise. The tracking device for cargo "${securityData.shipmentDetails.cargo}" has had its SIM card replaced, which could indicate unauthorized access or hijacking attempt. Immediate verification with the driver is required. Contact fleet security at SECURITY-TEAM-1 immediately.`;
    } else if (securityData.deviceSwapDetected) {
      alertMessage = `⚠️ SECURITY ALERT: Device swap detected for shipment ${securityData.shipmentDetails.id}! The tracking device for cargo "${securityData.shipmentDetails.cargo}" has been changed. This may indicate a security breach. Verify with the driver immediately and check cargo integrity.`;
    } else {
      alertMessage = `⚠️ SECURITY NOTICE: Unusual activity detected for shipment ${securityData.shipmentDetails.id} carrying "${securityData.shipmentDetails.cargo}". Recommend driver verification via standard protocol.`;
    }
    
    return {
      message: alertMessage,
      timestamp: new Date().toISOString(),
      severity: securityData.simSwapDetected ? 'CRITICAL' : 'HIGH',
      recommendations: [
        'Contact driver through secondary channel',
        'Request visual confirmation of cargo',
        'Verify driver identity through security questions',
        'Alert nearest security team if confirmation fails'
      ]
    };
  }
}

/**
 * Triage device offline events using ML and Gemini LLM
 * @param {Object} contextData - Contextual data about the offline event
 * @returns {Promise<Object>} - Triage result with alert level and message
 */
async function triageOfflineEvent(contextData) {
  try {
    const response = await axios.post(`${PYTHON_BACKEND_URL}/api/alerts/triage-offline`, contextData);
    return response.data;
  } catch (error) {
    console.error('Error triaging offline event with Gemini:', error.response?.data || error.message);
    
    // For demo, generate a mock triage response based on congestion level
    let recommendedAlertLevel, message;
    const { congestionLevel, deviceId, phoneNumber, shipmentId, shipmentName, cargo } = contextData;
    
    if (congestionLevel === 'HIGH' || congestionLevel === 'VERY_HIGH') {
      recommendedAlertLevel = 'WARNING';
      message = `Device ${deviceId} (${phoneNumber}) for shipment ${shipmentName} (#${shipmentId}) has gone offline, but this is likely due to the HIGH network congestion in the area. Current cargo: "${cargo}". Recommend monitoring for 15 minutes before escalating. If connectivity is not restored within that time, upgrade to CRITICAL alert.`;
    } else if (congestionLevel === 'MEDIUM') {
      recommendedAlertLevel = 'WARNING';
      message = `Device ${deviceId} (${phoneNumber}) for shipment ${shipmentName} (#${shipmentId}) has gone offline with MEDIUM network congestion in the area. This could be related to network issues or potential device failure. Current cargo: "${cargo}". Recommend attempting to contact driver via phone while monitoring for 10 minutes.`;
    } else {
      recommendedAlertLevel = 'CRITICAL';
      message = `ATTENTION REQUIRED: Device ${deviceId} (${phoneNumber}) for shipment ${shipmentName} (#${shipmentId}) has gone offline in an area with LOW network congestion. This suggests a device failure or potential security event rather than connectivity issues. Current cargo: "${cargo}". Immediate action required: contact driver and dispatch security team if no response within 5 minutes.`;
    }
    
    return {
      recommendedAlertLevel,
      message,
      confidence: Math.floor(70 + Math.random() * 25) + '%',
      factors: {
        congestionImpact: congestionLevel === 'HIGH' ? 'SIGNIFICANT' : 'MINIMAL',
        historicalPattern: Math.random() > 0.7 ? 'CONSISTENT' : 'ANOMALOUS',
        securityRisk: congestionLevel === 'LOW' ? 'ELEVATED' : 'NORMAL'
      }
    };
  }
}

module.exports = {
  startSimulation,
  stopSimulation,
  processAlert,
  analyzeRouteRisk,
  generateSecurityAlert,
  triageOfflineEvent
};