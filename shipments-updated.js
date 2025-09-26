const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const nokiaApi = require('../services/nokia-api');
const pythonApi = require('../services/python-api');

// Get all active shipments
router.get('/active', (req, res) => {
  res.json(req.dataStore.shipments.filter(s => s.status !== 'Completed'));
});

// Get historical shipments
router.get('/history', (req, res) => {
  res.json(req.dataStore.shipments.filter(s => s.status === 'Completed'));
});

// Get a specific shipment
router.get('/:id', (req, res) => {
  const shipment = req.dataStore.shipments.find(s => s.id === req.params.id);
  
  if (!shipment) {
    return res.status(404).json({ error: true, message: 'Shipment not found' });
  }
  
  res.json(shipment);
});

// FEATURE MODULE 1: Predictive ETA & Route Risk Analysis
router.post('/analyze-route', async (req, res) => {
  try {
    const { route, departureTime, phoneNumber } = req.body;
    
    if (!route || !departureTime) {
      return res.status(400).json({ error: true, message: 'Missing required fields' });
    }
    
    console.log(`Analyzing route risk for planned departure at ${departureTime}...`);
    
    // Extract critical checkpoints from the route
    const checkpoints = [];
    // For simplicity, we'll use start, middle, and end points
    checkpoints.push(route[0]); // starting point
    checkpoints.push(route[Math.floor(route.length / 2)]); // midpoint
    checkpoints.push(route[route.length - 1]); // destination
    
    // Estimated arrival times at each checkpoint (simplified)
    const estimatedTimes = [];
    const startTime = new Date(departureTime).getTime();
    
    // Simple time calculations - 1 hour to midpoint, 2 hours to destination
    estimatedTimes.push(new Date(startTime + 3600000).toISOString()); // 1 hour to midpoint
    estimatedTimes.push(new Date(startTime + 7200000).toISOString()); // 2 hours to destination
    
    // Call Nokia Population Density API for each checkpoint
    const densityResults = [];
    
    for (let i = 0; i < checkpoints.length; i++) {
      if (i === 0) continue; // Skip starting point density check
      
      // Create payload for Population Density API
      const checkpoint = checkpoints[i];
      const estimatedTime = estimatedTimes[i-1];
      
      // Calculate polygon around checkpoint for query (simplified to a box)
      const polygonBox = {
        topLeft: [checkpoint[0] + 0.01, checkpoint[1] - 0.01],
        topRight: [checkpoint[0] + 0.01, checkpoint[1] + 0.01],
        bottomRight: [checkpoint[0] - 0.01, checkpoint[1] + 0.01],
        bottomLeft: [checkpoint[0] - 0.01, checkpoint[1] - 0.01]
      };
      
      // Convert to format needed by Nokia API (simplified)
      const polygon = [
        polygonBox.topLeft,
        polygonBox.topRight,
        polygonBox.bottomRight,
        polygonBox.bottomLeft,
        polygonBox.topLeft // Close the polygon
      ];
      
      // Calculate time window for the query (30 mins before and after estimated arrival)
      const startTimeWindow = new Date(new Date(estimatedTime).getTime() - 1800000).toISOString();
      const endTimeWindow = new Date(new Date(estimatedTime).getTime() + 1800000).toISOString();
      
      console.log(`Querying population density for checkpoint ${i} at time ${estimatedTime}`);
      
      try {
        // Call Nokia API to get population density forecast
        const densityResponse = await nokiaApi.queryPopulationDensity({
          polygon: polygon,
          startTime: startTimeWindow,
          endTime: endTimeWindow
        });
        
        densityResults.push({
          checkpoint: i,
          estimatedTime: estimatedTime,
          density: densityResponse.density,
          congestionLevel: densityResponse.congestionLevel || 'MEDIUM'
        });
      } catch (error) {
        console.error(`Error querying population density for checkpoint ${i}:`, error);
        // Provide fallback values if API fails
        densityResults.push({
          checkpoint: i,
          estimatedTime: estimatedTime,
          density: 'UNKNOWN',
          congestionLevel: 'MEDIUM'
        });
      }
    }
    
    // Forward to Python backend for analysis
    console.log('Sending to Python backend for comprehensive risk analysis...');
    const riskAnalysis = await pythonApi.analyzeRouteRisk({
      route,
      departureTime,
      checkpoints,
      estimatedTimes,
      densityResults
    });
    
    // Enhance the response with the Python analysis
    const response = {
      routeId: uuidv4(),
      departureTime,
      checkpoints: checkpoints.length,
      riskScore: riskAnalysis.riskScore,
      riskLevel: riskAnalysis.riskLevel,
      adjustedEta: riskAnalysis.adjustedEta,
      confidence: riskAnalysis.confidence + '%',
      hotspots: riskAnalysis.hotspots,
      densityForecast: densityResults,
      timestamp: new Date().toISOString()
    };
    
    // Store the analysis for future reference
    if (!req.dataStore.routeAnalysis) {
      req.dataStore.routeAnalysis = [];
    }
    req.dataStore.routeAnalysis.push(response);
    
    res.status(200).json(response);
    
  } catch (error) {
    console.error('Error analyzing route:', error);
    res.status(500).json({
      error: true,
      message: error.message || 'Failed to analyze route'
    });
  }
});

// FEATURE MODULE 2: Enhanced Driver & Device Security
router.post('/:id/verify-security', async (req, res) => {
  try {
    const shipmentId = req.params.id;
    const shipment = req.dataStore.shipments.find(s => s.id === shipmentId);
    
    if (!shipment) {
      return res.status(404).json({ error: true, message: 'Shipment not found' });
    }
    
    console.log(`Verifying security for shipment ${shipmentId}, device ${shipment.deviceNumber}...`);
    
    // Set the check period for SIM swap (48 hours in seconds)
    const maxAgeSecs = 48 * 60 * 60;
    
    // Call Nokia SIM Swap API to check if the SIM has been swapped
    const simSwapResponse = await nokiaApi.checkSimSwap({
      phoneNumber: shipment.deviceNumber,
      maxAge: maxAgeSecs
    });
    
    // If device swap check was requested as an additional measure
    let deviceSwapResponse = null;
    if (req.query.includeDeviceCheck === 'true') {
      deviceSwapResponse = await nokiaApi.checkDeviceSwap({
        phoneNumber: shipment.deviceNumber,
        maxAge: maxAgeSecs
      });
    }
    
    // Define the security status based on the responses
    let securityStatus, securityRisk, alertMessage;
    
    if (simSwapResponse.swapped) {
      securityStatus = 'CRITICAL';
      securityRisk = 'HIGH';
      
      // Send to Python/Gemini for intelligent alert
      const alertDetails = await pythonApi.generateSecurityAlert({
        simSwapDetected: true,
        deviceSwapDetected: deviceSwapResponse?.swapped || false,
        shipmentDetails: {
          id: shipment.id,
          name: shipment.name,
          cargo: shipment.cargo,
          status: shipment.status
        }
      });
      
      alertMessage = alertDetails.message;
      
      // Notify clients via websocket about the security alert
      req.io.emit('security-alert', {
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        severity: securityStatus,
        message: alertMessage,
        timestamp: new Date().toISOString()
      });
    } else {
      securityStatus = 'OK';
      securityRisk = 'LOW';
      alertMessage = 'Security check passed. Driver\'s SIM card is secure.';
    }
    
    // Record the security check
    if (!shipment.securityChecks) {
      shipment.securityChecks = [];
    }
    
    const securityCheck = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      type: 'SIM_SWAP',
      result: securityStatus,
      details: {
        simSwapped: simSwapResponse.swapped,
        deviceSwapped: deviceSwapResponse?.swapped || false,
        alert: alertMessage
      }
    };
    
    shipment.securityChecks.push(securityCheck);
    
    res.json({
      shipmentId,
      deviceNumber: shipment.deviceNumber,
      securityStatus,
      risk: securityRisk,
      message: alertMessage,
      checkTime: securityCheck.timestamp,
      deviceCheck: deviceSwapResponse !== null
    });
    
  } catch (error) {
    console.error('Error verifying security:', error);
    res.status(500).json({
      error: true,
      message: error.message || 'Failed to verify device security'
    });
  }
});

// FEATURE MODULE 3: Intelligent Alert Triage
router.post('/webhooks/device-offline', async (req, res) => {
  try {
    // This webhook would be registered with Nokia Device Status API
    const { deviceId, phoneNumber, status, timestamp } = req.body;
    
    if (!phoneNumber || status !== 'OFFLINE') {
      // Only process offline events
      return res.status(200).json({ received: true });
    }
    
    console.log(`Device offline event received for ${phoneNumber} at ${timestamp}`);
    
    // Find associated shipment
    const shipment = req.dataStore.shipments.find(s => 
      s.deviceNumber === phoneNumber && s.status === 'In Transit'
    );
    
    if (!shipment) {
      console.log(`No active shipment found for device ${phoneNumber}`);
      return res.status(200).json({ received: true, processed: false });
    }
    
    // Instead of immediately alerting, check network congestion for context
    const lastLocation = shipment.lastKnownLocation;
    
    if (!lastLocation) {
      console.log('No location data available for contextual analysis');
      // Default to critical alert if we can't determine context
      triggerAlert('CRITICAL', 'No location data available for context', shipment, req);
      return res.status(200).json({ received: true, processed: true });
    }
    
    // Query congestion insights API for current network conditions at location
    const congestionResponse = await nokiaApi.queryCongestionInsights({
      latitude: lastLocation.latitude,
      longitude: lastLocation.longitude,
      radius: 2000 // 2km radius
    });
    
    const congestionLevel = congestionResponse.congestion || 'MEDIUM';
    console.log(`Current congestion level at device location: ${congestionLevel}`);
    
    // Prepare data for intelligent analysis
    const contextData = {
      deviceId,
      phoneNumber,
      timestamp,
      shipmentId: shipment.id,
      shipmentName: shipment.name,
      cargo: shipment.cargo,
      lastKnownLocation: lastLocation,
      congestionLevel
    };
    
    // Send to Python backend for Gemini-based intelligent triage
    const triageResult = await pythonApi.triageOfflineEvent(contextData);
    
    // Process the result and determine alert level
    let alertLevel;
    if (congestionLevel === 'HIGH') {
      // Likely just a network issue
      alertLevel = 'WARNING';
    } else if (congestionLevel === 'LOW') {
      // Higher chance of actual device failure
      alertLevel = 'CRITICAL';
    } else {
      // Use the ML-determined level
      alertLevel = triageResult.recommendedAlertLevel;
    }
    
    // Trigger the appropriate alert with the Gemini-generated message
    triggerAlert(alertLevel, triageResult.message, shipment, req);
    
    // Record the event in shipment history
    if (!shipment.alerts) shipment.alerts = [];
    shipment.alerts.push({
      id: uuidv4(),
      type: 'DEVICE_OFFLINE',
      level: alertLevel,
      timestamp: new Date().toISOString(),
      message: triageResult.message,
      context: {
        congestionLevel,
        location: lastLocation
      }
    });
    
    res.status(200).json({ 
      received: true, 
      processed: true,
      alertLevel,
      shipmentId: shipment.id
    });
    
  } catch (error) {
    console.error('Error processing device offline event:', error);
    res.status(500).json({
      error: true,
      message: error.message || 'Failed to process device offline event'
    });
  }
});

// Helper function for triggering alerts
function triggerAlert(level, message, shipment, req) {
  console.log(`Triggering ${level} alert for shipment ${shipment.id}: ${message}`);
  
  // Send alert via websocket
  req.io.emit('shipment-alert', {
    id: uuidv4(),
    shipmentId: shipment.id,
    level,
    message,
    timestamp: new Date().toISOString()
  });
  
  // For critical alerts, also trigger SMS notification via Nokia APIs
  if (level === 'CRITICAL' && shipment.contactPhone) {
    nokiaApi.sendSmsAlert({
      to: shipment.contactPhone,
      message: `ALERT: ${message}`
    }).catch(err => {
      console.error('Failed to send SMS alert:', err);
    });
  }
}

// Provision a new trip
router.post('/provision', async (req, res) => {
  try {
    const {
      name,
      origin,
      destination,
      cargo,
      route,
      requiredTemperature,
      deviceNumber,
      servicePriority = 'HIGH',
      qosProfile = 'DOWNLINK_H_UPLINK_M',
      contactPhone // Added for SMS alerts
    } = req.body;
    
    if (!name || !origin || !destination || !route || !requiredTemperature) {
      return res.status(400).json({ error: true, message: 'Missing required fields' });
    }
    
    const phoneNumber = deviceNumber || `+9999${Math.floor(10000 + Math.random() * 90000)}`;
    
    console.log(`Provisioning trip for device ${phoneNumber}...`);
    
    // Call Nokia API to create geofence subscription for route monitoring
    const geofenceResponse = await nokiaApi.createGeofenceSubscription({
      routeCoordinates: route,
      phoneNumber: phoneNumber,
      initialEvent: true
    });
    const geofenceSubscriptionId = geofenceResponse.subscriptionId;
    console.log(`Geofence created: ${geofenceSubscriptionId}`);
    
    // Call Nokia API to create network slice with area of service along the route
    const sliceResponse = await nokiaApi.createNetworkSlice({
      name: `LogiSlice-${name.replace(/\s+/g, '-')}`,
      areaOfService: route
    });
    const sliceId = sliceResponse.sliceId;
    console.log(`Network slice created: ${sliceId}`);
    
    // Call Nokia API to create device status subscription for connectivity monitoring
    const deviceStatusResponse = await nokiaApi.createDeviceStatusSubscription({
      phoneNumber: phoneNumber,
      type: 'org.camaraproject.device-status.v0.connectivity-status'
    });
    const deviceStatusSubscriptionId = deviceStatusResponse.subscriptionId;
    console.log(`Device status subscription created: ${deviceStatusSubscriptionId}`);
    
    // Call Nokia API to create congestion subscription for network monitoring
    const congestionResponse = await nokiaApi.createCongestionSubscription({
      phoneNumber: phoneNumber
    });
    const congestionSubscriptionId = congestionResponse.subscriptionId;
    console.log(`Congestion subscription created: ${congestionSubscriptionId}`);
    
    // Create shipment object with all tracking IDs
    const shipment = {
      id: uuidv4(),
      name,
      origin,
      destination,
      cargo,
      route,
      requiredTemperature,
      deviceNumber: phoneNumber,
      contactPhone, // Added for SMS alerts
      status: 'Provisioned',
      servicePriority,
      qosProfile,
      geofenceSubscriptionId,
      sliceId,
      deviceStatusSubscriptionId,
      congestionSubscriptionId,
      createdAt: new Date().toISOString(),
      resources: {
        geofence: geofenceResponse,
        slice: sliceResponse,
        deviceStatus: deviceStatusResponse,
        congestion: congestionResponse
      }
    };
    
    // Store shipment
    req.dataStore.shipments.push(shipment);
    
    // Notify clients via websocket
    req.io.emit('shipment-provisioned', {
      id: shipment.id,
      name: shipment.name,
      status: shipment.status,
      createdAt: shipment.createdAt
    });
    
    res.status(201).json(shipment);
  } catch (error) {
    console.error('Error provisioning trip:', error);
    res.status(500).json({
      error: true,
      message: error.message || 'Failed to provision trip'
    });
  }
});

// Start a trip
router.post('/:id/start', async (req, res) => {
  try {
    const shipmentId = req.params.id;
    const shipment = req.dataStore.shipments.find(s => s.id === shipmentId);
    
    if (!shipment) {
      return res.status(404).json({ error: true, message: 'Shipment not found' });
    }
    
    if (shipment.status !== 'Provisioned') {
      return res.status(400).json({
        error: true,
        message: 'Shipment must be in Provisioned state to start'
      });
    }
    
    console.log(`Starting trip for shipment ${shipment.id}...`);
    
    // Call Nokia API to activate the network slice
    console.log(`Activating network slice ${shipment.sliceId}...`);
    const activateResponse = await nokiaApi.activateNetworkSlice(shipment.sliceId);
    console.log('Network slice activated:', activateResponse);
    
    // Call Nokia API to attach device to slice
    console.log(`Attaching device ${shipment.deviceNumber} to slice ${shipment.sliceId}...`);
    const attachResponse = await nokiaApi.attachDeviceToSlice({
      sliceId: shipment.sliceId,
      phoneNumber: shipment.deviceNumber
    });
    const attachmentId = attachResponse.attachmentId;
    console.log('Device attached:', attachmentId);
    
    // Call Nokia API to create QoS session for guaranteed connectivity
    console.log(`Creating QoS session for device ${shipment.deviceNumber}...`);
    const qosResponse = await nokiaApi.createQoSSession({
      phoneNumber: shipment.deviceNumber,
      qosProfile: shipment.qosProfile || 'DOWNLINK_H_UPLINK_M',
      duration: 86400 // 24 hours
    });
    const qosSessionId = qosResponse.sessionId;
    console.log('QoS session created:', qosSessionId);
    
    // Get initial device location
    console.log(`Retrieving initial location for device ${shipment.deviceNumber}...`);
    const locationResponse = await nokiaApi.retrieveDeviceLocation({
      phoneNumber: shipment.deviceNumber
    });
    console.log('Initial location retrieved:', locationResponse);
    
    // Update shipment status and tracking information
    shipment.status = 'In Transit';
    shipment.startedAt = new Date().toISOString();
    shipment.attachmentId = attachmentId;
    shipment.qosSessionId = qosSessionId;
    shipment.lastKnownLocation = locationResponse.location || {
      latitude: shipment.route[0][0],
      longitude: shipment.route[0][1],
      timestamp: new Date().toISOString()
    };
    
    // Store initial telemetry
    if (!req.dataStore.telemetry) {
      req.dataStore.telemetry = {};
    }
    
    req.dataStore.telemetry[shipmentId] = {
      temperature: Math.floor(shipment.requiredTemperature - 1 + Math.random() * 2),
      humidity: Math.floor(50 + Math.random() * 10),
      batteryLevel: Math.floor(90 + Math.random() * 10),
      latitude: shipment.lastKnownLocation.latitude,
      longitude: shipment.lastKnownLocation.longitude,
      signalStrength: Math.floor(80 + Math.random() * 20),
      timestamp: new Date().toISOString()
    };
    
    // Notify Python backend to start IoT simulation
    console.log('Starting IoT simulation...');
    await pythonApi.startSimulation(shipment);
    
    // Notify clients
    req.io.emit('shipment-update', {
      id: shipment.id,
      name: shipment.name,
      status: shipment.status,
      startedAt: shipment.startedAt,
      lastKnownLocation: shipment.lastKnownLocation
    });
    
    // Send initial telemetry
    req.io.emit('telemetry-update', req.dataStore.telemetry[shipmentId]);
    
    // Add a status event to the history
    if (!shipment.history) {
      shipment.history = [];
    }
    
    shipment.history.push({
      event: 'Trip Started',
      timestamp: shipment.startedAt,
      details: {
        sliceId: shipment.sliceId,
        attachmentId: shipment.attachmentId,
        qosSessionId: shipment.qosSessionId
      }
    });
    
    res.json({
      id: shipment.id,
      status: shipment.status,
      startedAt: shipment.startedAt,
      message: 'Trip started successfully',
      sliceId: shipment.sliceId,
      attachmentId: shipment.attachmentId,
      qosSessionId: shipment.qosSessionId,
      initialLocation: shipment.lastKnownLocation
    });
  } catch (error) {
    console.error('Error starting trip:', error);
    res.status(500).json({
      error: true,
      message: error.message || 'Failed to start trip'
    });
  }
});

// Complete a trip
router.post('/:id/complete', async (req, res) => {
  try {
    const shipmentId = req.params.id;
    const shipment = req.dataStore.shipments.find(s => s.id === shipmentId);
    
    if (!shipment) {
      return res.status(404).json({ error: true, message: 'Shipment not found' });
    }
    
    if (shipment.status !== 'In Transit') {
      return res.status(400).json({
        error: true,
        message: 'Shipment must be in In Transit state to complete'
      });
    }
    
    console.log(`Completing trip for shipment ${shipment.id}...`);
    
    // Call Nokia API to release network resources
    
    // 1. Delete QoS Session
    if (shipment.qosSessionId) {
      console.log(`Deleting QoS session ${shipment.qosSessionId}...`);
      await nokiaApi.deleteQoSSession(shipment.qosSessionId);
      console.log('QoS session deleted');
    }
    
    // 2. Detach device from slice
    if (shipment.attachmentId) {
      console.log(`Detaching device ${shipment.deviceNumber} from slice ${shipment.sliceId}...`);
      await nokiaApi.detachDeviceFromSlice(shipment.attachmentId);
      console.log('Device detached from slice');
    }
    
    // 3. Deactivate network slice
    if (shipment.sliceId) {
      console.log(`Deactivating network slice ${shipment.sliceId}...`);
      await nokiaApi.deactivateNetworkSlice(shipment.sliceId);
      console.log('Network slice deactivated');
    }
    
    // 4. Delete geofence subscription
    if (shipment.geofenceSubscriptionId) {
      console.log(`Deleting geofence subscription ${shipment.geofenceSubscriptionId}...`);
      await nokiaApi.deleteGeofenceSubscription(shipment.geofenceSubscriptionId);
      console.log('Geofence subscription deleted');
    }
    
    // 5. Delete device status subscription
    if (shipment.deviceStatusSubscriptionId) {
      console.log(`Deleting device status subscription ${shipment.deviceStatusSubscriptionId}...`);
      await nokiaApi.deleteDeviceStatusSubscription(shipment.deviceStatusSubscriptionId);
      console.log('Device status subscription deleted');
    }
    
    // 6. Delete congestion subscription
    if (shipment.congestionSubscriptionId) {
      console.log(`Deleting congestion subscription ${shipment.congestionSubscriptionId}...`);
      await nokiaApi.deleteCongestionSubscription(shipment.congestionSubscriptionId);
      console.log('Congestion subscription deleted');
    }
    
    // Stop IoT simulation
    console.log('Stopping IoT simulation...');
    await pythonApi.stopSimulation(shipmentId);
    
    // Update shipment status
    shipment.status = 'Completed';
    shipment.completedAt = new Date().toISOString();
    
    // Calculate trip statistics
    const startTime = new Date(shipment.startedAt).getTime();
    const endTime = new Date(shipment.completedAt).getTime();
    const tripDurationMs = endTime - startTime;
    const tripHours = Math.floor(tripDurationMs / (1000 * 60 * 60));
    const tripMinutes = Math.floor((tripDurationMs % (1000 * 60 * 60)) / (1000 * 60));
    
    // Generate trip report
    const tripReport = {
      id: uuidv4(),
      shipmentId: shipment.id,
      startTime: shipment.startedAt,
      endTime: shipment.completedAt,
      duration: {
        hours: tripHours,
        minutes: tripMinutes,
        totalMinutes: Math.floor(tripDurationMs / (1000 * 60))
      },
      status: 'Success',
      networkPerformance: {
        sliceUtilization: Math.floor(70 + Math.random() * 25) + '%',
        averageSignalStrength: Math.floor(75 + Math.random() * 20) + '%',
        connectionUptime: '99.8%',
        qosCompliance: '98.7%',
        dataThroughput: (5 + Math.random() * 10).toFixed(2) + 'MB'
      }
    };
    
    // Store trip report
    if (!req.dataStore.tripReports) {
      req.dataStore.tripReports = [];
    }
    req.dataStore.tripReports.push(tripReport);
    shipment.tripReportId = tripReport.id;
    
    // Add a status event to the history
    if (!shipment.history) {
      shipment.history = [];
    }
    
    shipment.history.push({
      event: 'Trip Completed',
      timestamp: shipment.completedAt,
      details: {
        tripReportId: tripReport.id,
        duration: tripReport.duration
      }
    });
    
    // Notify clients
    req.io.emit('shipment-update', {
      id: shipment.id,
      name: shipment.name,
      status: shipment.status,
      completedAt: shipment.completedAt,
      tripReportId: tripReport.id
    });
    
    // Remove telemetry data
    if (req.dataStore.telemetry && req.dataStore.telemetry[shipmentId]) {
      delete req.dataStore.telemetry[shipmentId];
    }
    
    res.json({
      id: shipment.id,
      status: shipment.status,
      completedAt: shipment.completedAt,
      message: 'Trip completed successfully',
      tripReport: tripReport
    });
    
  } catch (error) {
    console.error('Error completing trip:', error);
    res.status(500).json({
      error: true,
      message: error.message || 'Failed to complete trip'
    });
  }
});

// Get trip report
router.get('/:id/report', (req, res) => {
  const shipment = req.dataStore.shipments.find(s => s.id === req.params.id);
  
  if (!shipment) {
    return res.status(404).json({ error: true, message: 'Shipment not found' });
  }
  
  if (shipment.status !== 'Completed') {
    return res.status(400).json({
      error: true,
      message: 'Trip report only available for completed shipments'
    });
  }
  
  if (!shipment.tripReportId) {
    return res.status(404).json({ error: true, message: 'Trip report not found' });
  }
  
  const tripReport = req.dataStore.tripReports.find(r => r.id === shipment.tripReportId);
  
  if (!tripReport) {
    return res.status(404).json({ error: true, message: 'Trip report not found' });
  }
  
  res.json(tripReport);
});

// Get shipment telemetry
router.get('/:id/telemetry', (req, res) => {
  const shipmentId = req.params.id;
  
  if (!req.dataStore.telemetry || !req.dataStore.telemetry[shipmentId]) {
    return res.status(404).json({
      error: true,
      message: 'Telemetry data not found for this shipment'
    });
  }
  
  res.json(req.dataStore.telemetry[shipmentId]);
});

// Export the router
module.exports = router;