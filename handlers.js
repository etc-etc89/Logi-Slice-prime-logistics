const nokiaApi = require('../services/nokia-api');

/**
 * Setup Socket.io event handlers
 * @param {Object} io - Socket.io server instance
 * @param {Object} dataStore - In-memory data store
 */
function setupSocketHandlers(io, dataStore) {
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);
    
    // Send initial data to the newly connected client
    socket.emit('init-data', {
      shipments: dataStore.shipments,
      telemetry: dataStore.telemetry,
      alerts: dataStore.alerts.slice(0, 10) // Send only the 10 most recent alerts
    });
    
    // Handle client requesting refresh of device location
    socket.on('refresh-location', async (data) => {
      try {
        const { shipmentId } = data;
        const shipment = dataStore.shipments.find(s => s.id === shipmentId);
        
        if (!shipment || shipment.status !== 'In Transit') {
          socket.emit('error', { message: 'Shipment not found or not in transit' });
          return;
        }
        
        console.log(`Refreshing location for shipment ${shipmentId}, device ${shipment.deviceNumber}`);
        
        // Get device location from Nokia API
        const locationResponse = await nokiaApi.retrieveDeviceLocation({
          phoneNumber: shipment.deviceNumber
        });
        
        // Update telemetry with latest location
        if (locationResponse && locationResponse.location) {
          const telemetry = dataStore.telemetry[shipmentId] || {};
          
          dataStore.telemetry[shipmentId] = {
            ...telemetry,
            latitude: locationResponse.location.latitude,
            longitude: locationResponse.location.longitude,
            timestamp: new Date().toISOString()
          };
          
          // Update shipment's last known location
          shipment.lastKnownLocation = {
            latitude: locationResponse.location.latitude,
            longitude: locationResponse.location.longitude,
            timestamp: new Date().toISOString()
          };
          
          // Emit updated telemetry to all clients
          io.emit('telemetry-update', dataStore.telemetry[shipmentId]);
          
          // Send success response to requesting client
          socket.emit('location-refreshed', {
            shipmentId,
            location: shipment.lastKnownLocation
          });
        } else {
          socket.emit('error', { message: 'Unable to retrieve location' });
        }
      } catch (error) {
        console.error('Error refreshing location:', error);
        socket.emit('error', { message: 'Failed to refresh location' });
      }
    });
    
    // Handle client requesting network status for a shipment
    socket.on('check-network-status', async (data) => {
      try {
        const { shipmentId } = data;
        const shipment = dataStore.shipments.find(s => s.id === shipmentId);
        
        if (!shipment || shipment.status !== 'In Transit') {
          socket.emit('error', { message: 'Shipment not found or not in transit' });
          return;
        }
        
        console.log(`Checking network status for shipment ${shipmentId}, device ${shipment.deviceNumber}`);
        
        // Get device connectivity status from Nokia API
        const connectivityResponse = await nokiaApi.getDeviceConnectivityStatus({
          phoneNumber: shipment.deviceNumber
        });
        
        // Get network congestion data from Nokia API
        const congestionResponse = await nokiaApi.fetchCongestionData({
          phoneNumber: shipment.deviceNumber
        });
        
        // Get QoS session status if available
        let qosResponse = null;
        if (shipment.qosSessionId) {
          qosResponse = await nokiaApi.getQoSSession(shipment.qosSessionId);
        }
        
        // Get device attachment status if available
        let attachmentResponse = null;
        if (shipment.attachmentId) {
          attachmentResponse = await nokiaApi.getDeviceAttachmentStatus(shipment.attachmentId);
        }
        
        // Get slice status if available
        let sliceResponse = null;
        if (shipment.sliceId) {
          sliceResponse = await nokiaApi.getNetworkSlice(shipment.sliceId);
        }
        
        // Compile network status data
        const networkStatus = {
          shipmentId,
          connectivity: connectivityResponse?.status || 'UNKNOWN',
          congestionLevel: congestionResponse?.congestionLevel || 'UNKNOWN',
          qosStatus: qosResponse?.status || 'UNKNOWN',
          sliceStatus: sliceResponse?.status || 'UNKNOWN',
          attachmentStatus: attachmentResponse?.status || 'UNKNOWN',
          timestamp: new Date().toISOString()
        };
        
        // Update telemetry with signal strength based on congestion
        if (congestionResponse && congestionResponse.congestionLevel) {
          const telemetry = dataStore.telemetry[shipmentId] || {};
          
          // Set signal strength based on congestion level
          let signalStrength = telemetry.signalStrength || 80;
          
          switch (congestionResponse.congestionLevel) {
            case 'VERY_HIGH':
              signalStrength = Math.floor(20 + Math.random() * 10);
              break;
            case 'HIGH':
              signalStrength = Math.floor(30 + Math.random() * 20);
              break;
            case 'MEDIUM':
              signalStrength = Math.floor(50 + Math.random() * 20);
              break;
            case 'LOW':
              signalStrength = Math.floor(70 + Math.random() * 15);
              break;
            case 'VERY_LOW':
              signalStrength = Math.floor(85 + Math.random() * 15);
              break;
            default:
              // Keep existing or default to 80
              signalStrength = telemetry.signalStrength || 80;
          }
          
          dataStore.telemetry[shipmentId] = {
            ...telemetry,
            signalStrength,
            timestamp: new Date().toISOString()
          };
          
          // Emit updated telemetry to all clients
          io.emit('telemetry-update', dataStore.telemetry[shipmentId]);
        }
        
        // Send network status to requesting client
        socket.emit('network-status', networkStatus);
        
        // Send to all clients
        io.emit('network-update', networkStatus);
      } catch (error) {
        console.error('Error checking network status:', error);
        socket.emit('error', { message: 'Failed to check network status' });
      }
    });
    
    // Handle client requesting QoS boost
    socket.on('boost-qos', async (data) => {
      try {
        const { shipmentId, duration = 3600 } = data;
        const shipment = dataStore.shipments.find(s => s.id === shipmentId);
        
        if (!shipment || shipment.status !== 'In Transit') {
          socket.emit('error', { message: 'Shipment not found or not in transit' });
          return;
        }
        
        console.log(`Boosting QoS for shipment ${shipmentId}, device ${shipment.deviceNumber}`);
        
        // Delete existing QoS session if any
        if (shipment.qosSessionId) {
          await nokiaApi.deleteQoSSession(shipment.qosSessionId);
        }
        
        // Create new QoS session with highest priority
        const qosResponse = await nokiaApi.createQoSSession({
          phoneNumber: shipment.deviceNumber,
          qosProfile: 'DOWNLINK_H_UPLINK_H',
          duration: duration
        });
        
        // Update shipment with new QoS session ID
        shipment.qosSessionId = qosResponse.sessionId;
        
        // Create info alert for QoS boost
        const alertData = {
          id: Date.now().toString(),
          shipmentId: shipment.id,
          severity: 'info',
          message: `QoS boosted to highest priority for ${Math.round(duration/3600)} hour(s)`,
          timestamp: new Date().toISOString()
        };
        
        // Store alert
        if (!dataStore.alerts) {
          dataStore.alerts = [];
        }
        dataStore.alerts.push(alertData);
        
        // Emit alert to all clients
        io.emit('alert', alertData);
        
        // Send success response to requesting client
        socket.emit('qos-boosted', {
          shipmentId,
          qosSessionId: qosResponse.sessionId,
          qosProfile: 'DOWNLINK_H_UPLINK_H',
          duration: duration,
          expiryTime: qosResponse.expiryTime
        });
      } catch (error) {
        console.error('Error boosting QoS:', error);
        socket.emit('error', { message: 'Failed to boost QoS' });
      }
    });
    
    // Handle client requesting location verification
    socket.on('verify-location', async (data) => {
      try {
        const { shipmentId, expectedLocation, radius = 1000 } = data;
        const shipment = dataStore.shipments.find(s => s.id === shipmentId);
        
        if (!shipment || shipment.status !== 'In Transit') {
          socket.emit('error', { message: 'Shipment not found or not in transit' });
          return;
        }
        
        if (!expectedLocation || !expectedLocation.latitude || !expectedLocation.longitude) {
          socket.emit('error', { message: 'Invalid expected location' });
          return;
        }
        
        console.log(`Verifying location for shipment ${shipmentId}, device ${shipment.deviceNumber}`);
        
        // Verify device location using Nokia API
        const verificationResponse = await nokiaApi.verifyDeviceLocation({
          phoneNumber: shipment.deviceNumber,
          center: [expectedLocation.latitude, expectedLocation.longitude],
          radius: radius
        });
        
        // Also get precise location
        const locationResponse = await nokiaApi.retrieveDeviceLocation({
          phoneNumber: shipment.deviceNumber
        });
        
        // Update telemetry with latest location if available
        if (locationResponse && locationResponse.location) {
          const telemetry = dataStore.telemetry[shipmentId] || {};
          
          dataStore.telemetry[shipmentId] = {
            ...telemetry,
            latitude: locationResponse.location.latitude,
            longitude: locationResponse.location.longitude,
            timestamp: new Date().toISOString()
          };
          
          // Update shipment's last known location
          shipment.lastKnownLocation = {
            latitude: locationResponse.location.latitude,
            longitude: locationResponse.location.longitude,
            timestamp: new Date().toISOString()
          };
          
          // Emit updated telemetry to all clients
          io.emit('telemetry-update', dataStore.telemetry[shipmentId]);
        }
        
        // Send verification result to requesting client
        socket.emit('location-verified', {
          shipmentId,
          verificationResult: verificationResponse.verificationResult,
          expectedLocation: {
            latitude: expectedLocation.latitude,
            longitude: expectedLocation.longitude
          },
          actualLocation: locationResponse?.location || null,
          timestamp: new Date().toISOString()
        });
        
        // If device is outside expected area, create alert
        if (verificationResponse.verificationResult === 'DEVICE_OUTSIDE') {
          // Create alert for location deviation
          const alertData = {
            id: Date.now().toString(),
            shipmentId: shipment.id,
            severity: 'warning',
            message: `Device location verification failed: device outside expected area`,
            locationData: {
              expected: {
                latitude: expectedLocation.latitude,
                longitude: expectedLocation.longitude,
                radius: radius
              },
              actual: locationResponse?.location || null
            },
            timestamp: new Date().toISOString()
          };
          
          // Store alert
          if (!dataStore.alerts) {
            dataStore.alerts = [];
          }
          dataStore.alerts.push(alertData);
          
          // Emit alert to all clients
          io.emit('alert', alertData);
        }
      } catch (error) {
        console.error('Error verifying location:', error);
        socket.emit('error', { message: 'Failed to verify location' });
      }
    });
    
    // Handle disconnection
    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
    
    // Handle error
    socket.on('error', (error) => {
      console.error('Socket error:', error);
    });
  });
}

module.exports = {
  setupSocketHandlers
};