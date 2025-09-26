const express = require('express');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();
const pythonApi = require('../services/python-api');
const nokiaApi = require('../services/nokia-api');

/**
 * Utility function to find shipment by subscription ID
 * @param {Object} dataStore - Data store
 * @param {string} subscriptionId - Subscription ID
 * @returns {Object} - Found shipment or null
 */
function findShipmentBySubscription(dataStore, subscriptionId, subscriptionType) {
  // Try first with the specific subscription type field
  let shipment;
  
  // Check different subscription ID fields based on type
  switch(subscriptionType) {
    case 'geofence':
      shipment = dataStore.shipments.find(
        s => s.geofenceSubscriptionId === subscriptionId && s.status === 'In Transit'
      );
      break;
    case 'device-status':
      shipment = dataStore.shipments.find(
        s => s.deviceStatusSubscriptionId === subscriptionId && s.status === 'In Transit'
      );
      break;
    case 'congestion':
      shipment = dataStore.shipments.find(
        s => s.congestionSubscriptionId === subscriptionId && s.status === 'In Transit'
      );
      break;
    case 'slice-notification':
      shipment = dataStore.shipments.find(
        s => s.sliceId === subscriptionId && (s.status === 'In Transit' || s.status === 'Provisioned')
      );
      break;
    case 'device-attachment':
      shipment = dataStore.shipments.find(
        s => s.attachmentId === subscriptionId && s.status === 'In Transit'
      );
      break;
    case 'qos-notification':
      shipment = dataStore.shipments.find(
        s => s.qosSessionId === subscriptionId && s.status === 'In Transit'
      );
      break;
    default:
      // Generic fallback search through all subscription types
      shipment = dataStore.shipments.find(
        s => (s.geofenceSubscriptionId === subscriptionId || 
              s.deviceStatusSubscriptionId === subscriptionId ||
              s.congestionSubscriptionId === subscriptionId ||
              s.sliceId === subscriptionId ||
              s.attachmentId === subscriptionId ||
              s.qosSessionId === subscriptionId) && 
              s.status === 'In Transit'
      );
  }
  
  return shipment;
}

/**
 * Utility function to create and store an alert
 * @param {Object} req - Request object with dataStore and io
 * @param {Object} shipment - Shipment object
 * @param {Object} alertData - Raw alert data
 * @param {string} severity - Alert severity level (info, warning, critical)
 * @returns {Promise<Object>} - Created alert
 */
async function createAlert(req, shipment, alertData, severity = 'warning') {
  try {
    // Send to Python backend for processing with Gemini
    const processedAlert = await pythonApi.processAlert(alertData);
    
    // Create alert object
    const alert = {
      id: uuidv4(),
      shipmentId: shipment.id,
      severity: severity,
      message: processedAlert.message,
      rawData: alertData,
      timestamp: new Date().toISOString()
    };
    
    // Store alert
    req.dataStore.alerts.push(alert);
    
    // Update shipment history
    if (!shipment.history) {
      shipment.history = [];
    }
    
    shipment.history.push({
      event: alertData.event,
      timestamp: alert.timestamp,
      details: alertData
    });
    
    // Notify clients
    req.io.emit('alert', alert);
    
    return alert;
  } catch (error) {
    console.error('Error creating alert:', error);
    
    // Create a simple alert if Gemini processing fails
    const fallbackAlert = {
      id: uuidv4(),
      shipmentId: shipment.id,
      severity: severity,
      message: `${alertData.event}: ${alertData.details || 'Issue detected with shipment'}`,
      rawData: alertData,
      timestamp: new Date().toISOString()
    };
    
    // Store alert
    req.dataStore.alerts.push(fallbackAlert);
    
    // Notify clients
    req.io.emit('alert', fallbackAlert);
    
    return fallbackAlert;
  }
}

// Nokia Geofencing webhook endpoint
router.post('/geofence', async (req, res) => {
  try {
    // Acknowledge receipt to Nokia API immediately to meet response time requirements
    res.status(200).send('OK');
    
    // Destructure the webhook payload
    const { eventType, subscriptionId, areaData, deviceData } = req.body;
    
    console.log(`Received geofence event: ${eventType} for subscription ${subscriptionId}`);
    
    // Find associated shipment
    const shipment = findShipmentBySubscription(req.dataStore, subscriptionId, 'geofence');
    
    if (!shipment) {
      console.log(`No active shipment found for geofence subscription ${subscriptionId}`);
      return;
    }
    
    // Get telemetry data
    const telemetry = req.dataStore.telemetry[shipment.id] || {};
    
    // Parse event type to determine action
    if (eventType === 'org.camaraproject.geofencing-subscriptions.v0.area-exited') {
      // Device has exited the geofence area - create route deviation alert
      const alertData = {
        event: 'Route Deviation',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: deviceData?.location ? 
          [deviceData.location.latitude, deviceData.location.longitude] :
          [telemetry.latitude, telemetry.longitude],
        areaName: areaData?.name || 'Delivery route',
        temperature: telemetry.temperature,
        timestamp: new Date().toISOString(),
        details: `Device has exited the designated route corridor`
      };
      
      // Create alert
      await createAlert(req, shipment, alertData, 'warning');
      
      // Get the latest device location for verification
      try {
        const locationData = await nokiaApi.retrieveDeviceLocation({ 
          phoneNumber: shipment.deviceNumber 
        });
        
        if (locationData && locationData.location) {
          // Update telemetry with accurate location
          telemetry.latitude = locationData.location.latitude;
          telemetry.longitude = locationData.location.longitude;
          
          // Store updated telemetry
          req.dataStore.telemetry[shipment.id] = {
            ...telemetry,
            timestamp: new Date().toISOString()
          };
          
          // Notify clients of updated location
          req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
        }
      } catch (locationError) {
        console.error('Error fetching device location:', locationError);
      }
    } else if (eventType === 'org.camaraproject.geofencing-subscriptions.v0.area-entered') {
      // Device has re-entered the geofence area
      const alertData = {
        event: 'Route Resumed',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: deviceData?.location ? 
          [deviceData.location.latitude, deviceData.location.longitude] :
          [telemetry.latitude, telemetry.longitude],
        areaName: areaData?.name || 'Delivery route',
        timestamp: new Date().toISOString(),
        details: `Device has returned to the designated route corridor`
      };
      
      // Create info alert for route resumption
      await createAlert(req, shipment, alertData, 'info');
    }
  } catch (error) {
    console.error('Error processing geofence webhook:', error);
  }
});

// Nokia Device Status webhook endpoint
router.post('/device-status', async (req, res) => {
  try {
    // Acknowledge receipt to Nokia API immediately
    res.status(200).send('OK');
    
    // Destructure the webhook payload
    const { eventType, subscriptionId, deviceStatusData } = req.body;
    
    console.log(`Received device status event: ${eventType} for subscription ${subscriptionId}`);
    
    // Find associated shipment
    const shipment = findShipmentBySubscription(req.dataStore, subscriptionId, 'device-status');
    
    if (!shipment) {
      console.log(`No active shipment found for device status subscription ${subscriptionId}`);
      return;
    }
    
    // Get telemetry data
    const telemetry = req.dataStore.telemetry[shipment.id] || {};
    
    // Parse event type to determine action
    if (eventType === 'org.camaraproject.device-status.v0.disconnected') {
      // Device has disconnected from the network
      const alertData = {
        event: 'Device Disconnected',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: [telemetry.latitude, telemetry.longitude],
        timestamp: new Date().toISOString(),
        details: `Device ${shipment.deviceNumber} has lost connection to the network`
      };
      
      // Update telemetry
      telemetry.signalStrength = 0;
      req.dataStore.telemetry[shipment.id] = {
        ...telemetry,
        timestamp: new Date().toISOString()
      };
      
      // Notify clients of updated telemetry
      req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
      
      // Create critical alert for disconnection
      await createAlert(req, shipment, alertData, 'critical');
    } else if (eventType === 'org.camaraproject.device-status.v0.connected') {
      // Device has reconnected to the network
      const alertData = {
        event: 'Device Connected',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: [telemetry.latitude, telemetry.longitude],
        timestamp: new Date().toISOString(),
        details: `Device ${shipment.deviceNumber} has reconnected to the network`,
        connectionType: deviceStatusData?.connectionType || '5G'
      };
      
      // Update telemetry
      telemetry.signalStrength = Math.floor(70 + Math.random() * 30); // Random strong signal
      req.dataStore.telemetry[shipment.id] = {
        ...telemetry,
        timestamp: new Date().toISOString()
      };
      
      // Notify clients of updated telemetry
      req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
      
      // Create info alert for reconnection
      await createAlert(req, shipment, alertData, 'info');
      
      // Refresh device location
      try {
        const locationData = await nokiaApi.retrieveDeviceLocation({ 
          phoneNumber: shipment.deviceNumber 
        });
        
        if (locationData && locationData.location) {
          // Update telemetry with accurate location
          telemetry.latitude = locationData.location.latitude;
          telemetry.longitude = locationData.location.longitude;
          
          // Store updated telemetry
          req.dataStore.telemetry[shipment.id] = {
            ...telemetry,
            timestamp: new Date().toISOString()
          };
          
          // Notify clients of updated location
          req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
        }
      } catch (locationError) {
        console.error('Error fetching device location:', locationError);
      }
    } else if (eventType === 'org.camaraproject.device-status.v0.roaming') {
      // Device has started roaming
      const alertData = {
        event: 'Device Roaming',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: [telemetry.latitude, telemetry.longitude],
        timestamp: new Date().toISOString(),
        details: `Device ${shipment.deviceNumber} is now roaming on a different network`
      };
      
      // Create warning alert for roaming
      await createAlert(req, shipment, alertData, 'warning');
    }
  } catch (error) {
    console.error('Error processing device status webhook:', error);
  }
});

// Nokia QoS webhook endpoint
router.post('/qos-notification', async (req, res) => {
  try {
    // Acknowledge receipt to Nokia API immediately
    res.status(200).send('OK');
    
    // Destructure the webhook payload
    const { eventType, sessionId, qosData } = req.body;
    
    console.log(`Received QoS event: ${eventType} for session ${sessionId}`);
    
    // Find associated shipment
    const shipment = findShipmentBySubscription(req.dataStore, sessionId, 'qos-notification');
    
    if (!shipment) {
      console.log(`No active shipment found for QoS session ${sessionId}`);
      return;
    }
    
    // Get telemetry data
    const telemetry = req.dataStore.telemetry[shipment.id] || {};
    
    // Parse event type to determine action
    if (eventType === 'org.camaraproject.quality-of-service-on-demand.v0.qos-degraded') {
      // QoS has degraded
      const alertData = {
        event: 'Network Quality Degraded',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: [telemetry.latitude, telemetry.longitude],
        timestamp: new Date().toISOString(),
        details: `Network quality of service has degraded below guaranteed levels`
      };
      
      // Update telemetry
      telemetry.signalStrength = Math.floor(30 + Math.random() * 30); // Random weaker signal
      req.dataStore.telemetry[shipment.id] = {
        ...telemetry,
        timestamp: new Date().toISOString()
      };
      
      // Notify clients of updated telemetry
      req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
      
      // Create warning alert
      await createAlert(req, shipment, alertData, 'warning');
      
      // Try to create a new QoS session with higher priority
      try {
        console.log(`Attempting to create new QoS session for ${shipment.deviceNumber} with higher priority...`);
        
        // Delete the existing QoS session first
        await nokiaApi.deleteQoSSession(sessionId);
        
        // Create new QoS session with higher priority
        const qosResponse = await nokiaApi.createQoSSession({
          phoneNumber: shipment.deviceNumber,
          qosProfile: 'DOWNLINK_H_UPLINK_H', // Highest priority
          duration: 86400 // 24 hours
        });
        
        // Update shipment with new QoS session ID
        shipment.qosSessionId = qosResponse.sessionId;
        console.log(`Created new QoS session: ${qosResponse.sessionId}`);
        
        // Create info alert for QoS recovery
        const recoveryAlertData = {
          event: 'Network Quality Recovery',
          shipmentId: shipment.id,
          deviceNumber: shipment.deviceNumber,
          location: [telemetry.latitude, telemetry.longitude],
          timestamp: new Date().toISOString(),
          details: `Established new higher-priority QoS session to maintain connectivity`
        };
        
        await createAlert(req, shipment, recoveryAlertData, 'info');
      } catch (qosError) {
        console.error('Error creating new QoS session:', qosError);
      }
    } else if (eventType === 'org.camaraproject.quality-of-service-on-demand.v0.qos-improved') {
      // QoS has improved
      const alertData = {
        event: 'Network Quality Improved',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: [telemetry.latitude, telemetry.longitude],
        timestamp: new Date().toISOString(),
        details: `Network quality of service has improved to guaranteed levels`
      };
      
      // Update telemetry
      telemetry.signalStrength = Math.floor(70 + Math.random() * 30); // Random stronger signal
      req.dataStore.telemetry[shipment.id] = {
        ...telemetry,
        timestamp: new Date().toISOString()
      };
      
      // Notify clients of updated telemetry
      req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    } else if (eventType === 'org.camaraproject.quality-of-service-on-demand.v0.qos-expired') {
      // QoS session has expired
      const alertData = {
        event: 'QoS Session Expired',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        location: [telemetry.latitude, telemetry.longitude],
        timestamp: new Date().toISOString(),
        details: `Quality of service session has expired`
      };
      
      // Create warning alert
      await createAlert(req, shipment, alertData, 'warning');
      
      // Try to create a new QoS session
      try {
        console.log(`Attempting to create new QoS session for ${shipment.deviceNumber}...`);
        
        // Create new QoS session
        const qosResponse = await nokiaApi.createQoSSession({
          phoneNumber: shipment.deviceNumber,
          qosProfile: shipment.qosProfile || 'DOWNLINK_H_UPLINK_M',
          duration: 86400 // 24 hours
        });
        
        // Update shipment with new QoS session ID
        shipment.qosSessionId = qosResponse.sessionId;
        console.log(`Created new QoS session: ${qosResponse.sessionId}`);
        
        // Create info alert for QoS renewal
        const renewalAlertData = {
          event: 'QoS Session Renewed',
          shipmentId: shipment.id,
          deviceNumber: shipment.deviceNumber,
          location: [telemetry.latitude, telemetry.longitude],
          timestamp: new Date().toISOString(),
          details: `Created new QoS session to maintain connectivity`
        };
        
        await createAlert(req, shipment, renewalAlertData, 'info');
      } catch (qosError) {
        console.error('Error creating new QoS session:', qosError);
      }
    }
  } catch (error) {
    console.error('Error processing QoS webhook:', error);
  }
});

// Nokia Slice Notification webhook endpoint
router.post('/slice-notification', async (req, res) => {
  try {
    // Acknowledge receipt to Nokia API immediately
    res.status(200).send('OK');
    
    // Destructure the webhook payload
    const { eventType, sliceId, sliceData } = req.body;
    
    console.log(`Received slice event: ${eventType} for slice ${sliceId}`);
    
    // Find associated shipment
    const shipment = findShipmentBySubscription(req.dataStore, sliceId, 'slice-notification');
    
    if (!shipment) {
      console.log(`No active shipment found for slice ${sliceId}`);
      return;
    }
    
    // Get telemetry data
    const telemetry = req.dataStore.telemetry[shipment.id] || {};
    
    // Parse event type to determine action
    if (eventType === 'org.camaraproject.network-slicing.v0.slice-created') {
      // Slice has been created
      const alertData = {
        event: 'Network Slice Created',
        shipmentId: shipment.id,
        sliceId: sliceId,
        timestamp: new Date().toISOString(),
        details: `Dedicated network slice has been successfully created for shipment`
      };
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    } else if (eventType === 'org.camaraproject.network-slicing.v0.slice-modified') {
      // Slice has been modified
      const alertData = {
        event: 'Network Slice Modified',
        shipmentId: shipment.id,
        sliceId: sliceId,
        timestamp: new Date().toISOString(),
        details: `Network slice configuration has been modified`
      };
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    } else if (eventType === 'org.camaraproject.network-slicing.v0.slice-deleted') {
      // Slice has been deleted
      const alertData = {
        event: 'Network Slice Deleted',
        shipmentId: shipment.id,
        sliceId: sliceId,
        timestamp: new Date().toISOString(),
        details: `Network slice has been deleted`
      };
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    } else if (eventType === 'org.camaraproject.network-slicing.v0.slice-activated') {
      // Slice has been activated
      const alertData = {
        event: 'Network Slice Activated',
        shipmentId: shipment.id,
        sliceId: sliceId,
        timestamp: new Date().toISOString(),
        details: `Network slice has been activated`
      };
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    } else if (eventType === 'org.camaraproject.network-slicing.v0.slice-deactivated') {
      // Slice has been deactivated
      const alertData = {
        event: 'Network Slice Deactivated',
        shipmentId: shipment.id,
        sliceId: sliceId,
        timestamp: new Date().toISOString(),
        details: `Network slice has been deactivated`
      };
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    }
  } catch (error) {
    console.error('Error processing slice notification webhook:', error);
  }
});

// Nokia Device Attachment webhook endpoint
router.post('/device-attachment', async (req, res) => {
  try {
    // Acknowledge receipt to Nokia API immediately
    res.status(200).send('OK');
    
    // Destructure the webhook payload
    const { eventType, attachmentId, attachmentData } = req.body;
    
    console.log(`Received device attachment event: ${eventType} for attachment ${attachmentId}`);
    
    // Find associated shipment
    const shipment = findShipmentBySubscription(req.dataStore, attachmentId, 'device-attachment');
    
    if (!shipment) {
      console.log(`No active shipment found for attachment ${attachmentId}`);
      return;
    }
    
    // Parse event type to determine action
    if (eventType === 'org.camaraproject.network-slice-device-attachment.v0.attachment-succeeded') {
      // Device has been successfully attached to slice
      const alertData = {
        event: 'Device Attached To Slice',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        sliceId: shipment.sliceId,
        timestamp: new Date().toISOString(),
        details: `Device successfully connected to dedicated network slice`
      };
      
      // Create info alert
      await createAlert(req, shipment, alertData, 'info');
    } else if (eventType === 'org.camaraproject.network-slice-device-attachment.v0.attachment-failed') {
      // Device attachment to slice has failed
      const alertData = {
        event: 'Device Attachment Failed',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        sliceId: shipment.sliceId,
        timestamp: new Date().toISOString(),
        details: `Failed to attach device to network slice`,
        errorCode: attachmentData?.errorCode,
        errorMessage: attachmentData?.errorMessage
      };
      
      // Create critical alert
      await createAlert(req, shipment, alertData, 'critical');
      
      // Try to attach device to slice again
      try {
        console.log(`Attempting to re-attach device ${shipment.deviceNumber} to slice ${shipment.sliceId}...`);
        
        // Re-attach device to slice
        const attachResponse = await nokiaApi.attachDeviceToSlice({
          sliceId: shipment.sliceId,
          phoneNumber: shipment.deviceNumber
        });
        
        // Update shipment with new attachment ID
        shipment.attachmentId = attachResponse.attachmentId;
        console.log(`Re-attached device: ${attachResponse.attachmentId}`);
        
        // Create info alert for successful re-attachment
        const reattachAlertData = {
          event: 'Device Re-Attached To Slice',
          shipmentId: shipment.id,
          deviceNumber: shipment.deviceNumber,
          sliceId: shipment.sliceId,
          timestamp: new Date().toISOString(),
          details: `Successfully re-attached device to network slice`
        };
        
        await createAlert(req, shipment, reattachAlertData, 'info');
      } catch (attachError) {
        console.error('Error re-attaching device to slice:', attachError);
      }
    } else if (eventType === 'org.camaraproject.network-slice-device-attachment.v0.attachment-detached') {
      // Device has been detached from slice
      const alertData = {
        event: 'Device Detached From Slice',
        shipmentId: shipment.id,
        deviceNumber: shipment.deviceNumber,
        sliceId: shipment.sliceId,
        timestamp: new Date().toISOString(),
        details: `Device has been disconnected from network slice`
      };
      
      // Create warning alert
      await createAlert(req, shipment, alertData, 'warning');
      
      // Only try to reattach if shipment is still in transit
      if (shipment.status === 'In Transit') {
        // Try to attach device to slice again
        try {
          console.log(`Attempting to re-attach device ${shipment.deviceNumber} to slice ${shipment.sliceId}...`);
          
          // Re-attach device to slice
          const attachResponse = await nokiaApi.attachDeviceToSlice({
            sliceId: shipment.sliceId,
            phoneNumber: shipment.deviceNumber
          });
          
          // Update shipment with new attachment ID
          shipment.attachmentId = attachResponse.attachmentId;
          console.log(`Re-attached device: ${attachResponse.attachmentId}`);
          
          // Create info alert for successful re-attachment
          const reattachAlertData = {
            event: 'Device Re-Attached To Slice',
            shipmentId: shipment.id,
            deviceNumber: shipment.deviceNumber,
            sliceId: shipment.sliceId,
            timestamp: new Date().toISOString(),
            details: `Successfully re-attached device to network slice`
          };
          
          await createAlert(req, shipment, reattachAlertData, 'info');
        } catch (attachError) {
          console.error('Error re-attaching device to slice:', attachError);
        }
      }
    }
  } catch (error) {
    console.error('Error processing device attachment webhook:', error);
  }
});

// Nokia Congestion webhook endpoint
router.post('/congestion-notification', async (req, res) => {
  try {
    // Acknowledge receipt to Nokia API immediately
    res.status(200).send('OK');
    
    // Destructure the webhook payload
    const { eventType, subscriptionId, congestionData } = req.body;
    
    console.log(`Received congestion event: ${eventType} for subscription ${subscriptionId}`);
    
    // Find associated shipment
    const shipment = findShipmentBySubscription(req.dataStore, subscriptionId, 'congestion');
    
    if (!shipment) {
      console.log(`No active shipment found for congestion subscription ${subscriptionId}`);
      return;
    }
    
    // Get telemetry data
    const telemetry = req.dataStore.telemetry[shipment.id] || {};
    
    // Parse congestion level and create appropriate alert
    const congestionLevel = congestionData?.congestionLevel || 'MEDIUM';
    let alertSeverity = 'info';
    let alertTitle = 'Network Congestion Update';
    
    switch (congestionLevel) {
      case 'HIGH':
      case 'VERY_HIGH':
        alertSeverity = 'warning';
        alertTitle = 'High Network Congestion';
        
        // Update telemetry to reflect congestion
        telemetry.signalStrength = Math.floor(30 + Math.random() * 20); // Random weaker signal
        break;
      case 'MEDIUM':
        alertSeverity = 'info';
        alertTitle = 'Medium Network Congestion';
        
        // Update telemetry
        telemetry.signalStrength = Math.floor(50 + Math.random() * 20); // Random medium signal
        break;
      case 'LOW':
      case 'VERY_LOW':
        alertSeverity = 'info';
        alertTitle = 'Low Network Congestion';
        
        // Update telemetry
        telemetry.signalStrength = Math.floor(70 + Math.random() * 30); // Random strong signal
        break;
    }
    
    // Store updated telemetry
    req.dataStore.telemetry[shipment.id] = {
      ...telemetry,
      timestamp: new Date().toISOString()
    };
    
    // Notify clients of updated telemetry
    req.io.emit('telemetry-update', req.dataStore.telemetry[shipment.id]);
    
    // Create alert data
    const alertData = {
      event: alertTitle,
      shipmentId: shipment.id,
      deviceNumber: shipment.deviceNumber,
      location: congestionData?.location ? 
        [congestionData.location.latitude, congestionData.location.longitude] :
        [telemetry.latitude, telemetry.longitude],
      timestamp: new Date().toISOString(),
      congestionLevel: congestionLevel,
      details: `Network congestion level is ${congestionLevel} in the current area`
    };
    
    // Create alert with appropriate severity
    await createAlert(req, shipment, alertData, alertSeverity);
    
    // If congestion is high, try to improve QoS
    if (congestionLevel === 'HIGH' || congestionLevel === 'VERY_HIGH') {
      try {
        console.log(`Attempting to improve QoS for device ${shipment.deviceNumber} due to high congestion...`);
        
        // If there's an existing QoS session, delete it first
        if (shipment.qosSessionId) {
          await nokiaApi.deleteQoSSession(shipment.qosSessionId);
        }
        
        // Create new QoS session with higher priority
        const qosResponse = await nokiaApi.createQoSSession({
          phoneNumber: shipment.deviceNumber,
          qosProfile: 'DOWNLINK_H_UPLINK_H', // Highest priority
          duration: 86400 // 24 hours
        });
        
        // Update shipment with new QoS session ID
        shipment.qosSessionId = qosResponse.sessionId;
        console.log(`Created new high-priority QoS session: ${qosResponse.sessionId}`);
        
        // Create info alert for QoS improvement
        const qosAlertData = {
          event: 'QoS Priority Increased',
          shipmentId: shipment.id,
          deviceNumber: shipment.deviceNumber,
          location: [telemetry.latitude, telemetry.longitude],
          timestamp: new Date().toISOString(),
          details: `Created higher-priority QoS session to combat network congestion`
        };
        
        await createAlert(req, shipment, qosAlertData, 'info');
      } catch (qosError) {
        console.error('Error creating high-priority QoS session:', qosError);
      }
    }
  } catch (error) {
    console.error('Error processing congestion webhook:', error);
  }
});

// Endpoint for receiving telemetry data from Python simulator
router.post('/telemetry', (req, res) => {
  try {
    const { shipmentId, ...telemetryData } = req.body;
    
    // Store latest telemetry
    req.dataStore.telemetry[shipmentId] = {
      ...telemetryData,
      timestamp: new Date().toISOString()
    };
    
    // Store in telemetry history for analytics
    if (!req.dataStore.telemetryHistory) {
      req.dataStore.telemetryHistory = {};
    }
    
    if (!req.dataStore.telemetryHistory[shipmentId]) {
      req.dataStore.telemetryHistory[shipmentId] = [];
    }
    
    // Keep only the last 1000 entries to prevent memory issues
    if (req.dataStore.telemetryHistory[shipmentId].length >= 1000) {
      req.dataStore.telemetryHistory[shipmentId].shift();
    }
    
    // Add to history
    req.dataStore.telemetryHistory[shipmentId].push({
      ...telemetryData,
      timestamp: new Date().toISOString()
    });
    
    // Check for temperature alerts
    const shipment = req.dataStore.shipments.find(s => s.id === shipmentId);
    
    if (shipment && 
        typeof telemetryData.temperature === 'number' &&
        typeof shipment.requiredTemperature === 'number') {
      
      const tempDiff = Math.abs(telemetryData.temperature - shipment.requiredTemperature);
      
      if (tempDiff > 3) {
        // Critical temperature deviation
        const alertData = {
          event: 'Critical Temperature Deviation',
          shipmentId: shipment.id,
          temperature: telemetryData.temperature,
          requiredTemperature: shipment.requiredTemperature,
          deviation: tempDiff.toFixed(1),
          location: telemetryData.latitude && telemetryData.longitude ? 
            [telemetryData.latitude, telemetryData.longitude] : undefined,
          timestamp: new Date().toISOString(),
          details: `Temperature is ${tempDiff.toFixed(1)}°C outside of allowed range`
        };
        
        // Create critical alert for major temperature deviation
        createAlert(req, shipment, alertData, 'critical');
      } else if (tempDiff > 2) {
        // Warning temperature deviation
        const alertData = {
          event: 'Temperature Deviation',
          shipmentId: shipment.id,
          temperature: telemetryData.temperature,
          requiredTemperature: shipment.requiredTemperature,
          deviation: tempDiff.toFixed(1),
          location: telemetryData.latitude && telemetryData.longitude ? 
            [telemetryData.latitude, telemetryData.longitude] : undefined,
          timestamp: new Date().toISOString(),
          details: `Temperature is ${tempDiff.toFixed(1)}°C outside of allowed range`
        };
        
        // Create warning alert for temperature deviation
        createAlert(req, shipment, alertData, 'warning');
      }
    }
    
    // Check battery level
    if (telemetryData.batteryLevel !== undefined && telemetryData.batteryLevel <= 20) {
      const alertData = {
        event: 'Low Battery',
        shipmentId: shipment.id,
        batteryLevel: telemetryData.batteryLevel,
        location: telemetryData.latitude && telemetryData.longitude ? 
          [telemetryData.latitude, telemetryData.longitude] : undefined,
        timestamp: new Date().toISOString(),
        details: `IoT device battery level is critically low: ${telemetryData.batteryLevel}%`
      };
      
      // Create warning alert for low battery
      createAlert(req, shipment, alertData, telemetryData.batteryLevel <= 10 ? 'critical' : 'warning');
    }
    
    // Notify clients
    req.io.emit('telemetry-update', {
      shipmentId,
      ...telemetryData,
      timestamp: new Date().toISOString()
    });
    
    res.status(200).send('OK');
  } catch (error) {
    console.error('Error processing telemetry:', error);
    res.status(500).json({ error: true, message: 'Failed to process telemetry data' });
  }
});

module.exports = router;