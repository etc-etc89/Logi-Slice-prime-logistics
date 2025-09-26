const axios = require('axios');
const { v4: uuidv4 } = require('uuid');

// Nokia Network-as-Code API service
const NOKIA_API_BASE_URL = process.env.NOKIA_API_BASE_URL || 'https://network-as-code.p-eu.rapidapi.com';
const NOKIA_RAPIDAPI_KEY = process.env.NOKIA_RAPIDAPI_KEY;
const WEBHOOK_PUBLIC_URL = process.env.WEBHOOK_PUBLIC_URL || 'https://your-ngrok-or-public-url.io';

// Create API client with headers for Network-as-Code API
const nacApiClient = axios.create({
  baseURL: NOKIA_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'network-as-code.nokia.rapidapi.com'
  }
});

// Create API client for Network Slicing API
const slicingApiClient = axios.create({
  baseURL: 'https://network-slicing.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'network-slicing.nokia.rapidapi.com'
  }
});

// Create API client for Device Status API
const deviceStatusApiClient = axios.create({
  baseURL: 'https://device-status.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'device-status.nokia.rapidapi.com'
  }
});

// Create API client for Location Retrieval API
const locationApiClient = axios.create({
  baseURL: 'https://location-retrieval.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'location-retrieval.nokia.rapidapi.com'
  }
});

// Create API client for Quality of Service API
const qosApiClient = axios.create({
  baseURL: 'https://quality-of-service-on-demand.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'quality-of-service-on-demand.nokia.rapidapi.com'
  }
});

// Create API client for Geofencing API
const geofencingApiClient = axios.create({
  baseURL: 'https://geofencing-subscriptions.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'geofencing-subscriptions.nokia.rapidapi.com'
  }
});

// Create API client for Device Attachment API
const deviceAttachApiClient = axios.create({
  baseURL: 'https://network-slice-device-attachment.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'network-slice-device-attachment.nokia.rapidapi.com'
  }
});

// Create API client for Congestion Insights API
const congestionApiClient = axios.create({
  baseURL: 'https://congestion-insights.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'congestion-insights.nokia.rapidapi.com'
  }
});

// Create API client for Population Density API
const populationDensityApiClient = axios.create({
  baseURL: 'https://population-density.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'population-density.nokia.rapidapi.com'
  }
});

// Create API client for SIM Security API
const simSecurityApiClient = axios.create({
  baseURL: 'https://sim-security.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'sim-security.nokia.rapidapi.com'
  }
});

// Create API client for SMS API
const smsApiClient = axios.create({
  baseURL: 'https://sms-api.p-eu.rapidapi.com',
  headers: {
    'Content-Type': 'application/json',
    'X-RapidAPI-Key': NOKIA_RAPIDAPI_KEY,
    'X-RapidAPI-Host': 'sms-api.nokia.rapidapi.com'
  }
});

/**
 * -------------------------------------------------------
 * NETWORK SLICING APIs - Core VIP lane functionality
 * -------------------------------------------------------
 */

/**
 * Creates a network slice for guaranteed connectivity
 * @param {Object} options - Configuration options
 * @param {string} options.name - Name of the slice (optional)
 * @param {Object} options.areaOfService - Geographic area for the slice (optional)
 * @returns {Promise<Object>} - Response with sliceId
 */
async function createNetworkSlice(options = {}) {
  try {
    const sliceName = options.name || `LogiSlice-Prime-${uuidv4().slice(0, 8)}`;
    
    const payload = {
      name: sliceName,
      notificationUrl: `${WEBHOOK_PUBLIC_URL}/webhooks/slice-notification`,
      notificationAuthToken: uuidv4(),
      networkIdentifier: {
        mcc: '236',
        mnc: '30'
      },
      sliceInfo: {
        serviceType: 1, // URLLC (Ultra-Reliable Low-Latency Communication)
        differentiator: '0003E8'
      },
      maxDataConnections: 5, // Limited to tracking device only
      maxDevices: 1, // Single IoT tracking device
      sliceUplinkThroughput: {
        guaranteed: 15, // 15 Mbps guaranteed
        maximum: 50 // 50 Mbps maximum
      },
      deviceUplinkThroughput: {
        guaranteed: 10, // 10 Mbps guaranteed per device
        maximum: 20 // 20 Mbps maximum per device
      }
    };
    
    // Add area of service if provided
    if (options.areaOfService) {
      payload.areaOfService = {
        polygon: options.areaOfService.map(point => ({
          lat: point[0],
          lon: point[1]
        }))
      };
    }
    
    const response = await slicingApiClient.post('/slices', payload);
    
    return {
      sliceId: response.data.id,
      ...response.data
    };
  } catch (error) {
    console.error('Error creating network slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response if API call fails
    return {
      sliceId: `mock-slice-${uuidv4().slice(0, 8)}`,
      message: 'Mock network slice created'
    };
  }
}

/**
 * Retrieves details of a specific network slice
 * @param {string} sliceId - The ID of the slice
 * @returns {Promise<Object>} - Slice details
 */
async function getNetworkSlice(sliceId) {
  try {
    const response = await slicingApiClient.get(`/slices/${sliceId}`);
    return response.data;
  } catch (error) {
    console.error('Error retrieving network slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: sliceId,
      name: `LogiSlice-Prime-Mock`,
      status: 'ACTIVE',
      message: 'Mock slice details retrieved'
    };
  }
}

/**
 * Retrieves all network slices
 * @returns {Promise<Array>} - List of slices
 */
async function getAllNetworkSlices() {
  try {
    const response = await slicingApiClient.get('/slices');
    return response.data;
  } catch (error) {
    console.error('Error retrieving all slices:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      slices: [
        { id: `mock-slice-1`, name: 'Mock Slice 1', status: 'ACTIVE' },
        { id: `mock-slice-2`, name: 'Mock Slice 2', status: 'INACTIVE' }
      ],
      message: 'Mock slices list retrieved'
    };
  }
}

/**
 * Activates a network slice
 * @param {string} sliceId - The slice ID to activate
 * @returns {Promise<Object>} - Response
 */
async function activateNetworkSlice(sliceId) {
  try {
    const response = await slicingApiClient.post(`/slices/${sliceId}/activate`);
    return response.data;
  } catch (error) {
    console.error('Error activating network slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: sliceId,
      status: 'ACTIVE',
      message: `Mock slice ${sliceId} activated`
    };
  }
}

/**
 * Deactivates a network slice
 * @param {string} sliceId - The slice ID to deactivate
 * @returns {Promise<Object>} - Response
 */
async function deactivateNetworkSlice(sliceId) {
  try {
    const response = await slicingApiClient.post(`/slices/${sliceId}/deactivate`);
    return response.data;
  } catch (error) {
    console.error('Error deactivating network slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: sliceId,
      status: 'INACTIVE',
      message: `Mock slice ${sliceId} deactivated`
    };
  }
}

/**
 * Deletes a network slice
 * @param {string} sliceId - The slice ID to delete
 * @returns {Promise<Object>} - Response
 */
async function deleteNetworkSlice(sliceId) {
  try {
    const response = await slicingApiClient.delete(`/slices/${sliceId}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting network slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      message: `Mock slice ${sliceId} deleted successfully`
    };
  }
}

/**
 * -------------------------------------------------------
 * DEVICE ATTACHMENT APIs - Connecting devices to slices
 * -------------------------------------------------------
 */

/**
 * Attaches a device to a network slice
 * @param {Object} options - Configuration options
 * @param {string} options.sliceId - The slice ID to attach to
 * @param {string} options.phoneNumber - Phone number of the device (optional)
 * @param {string} options.imsi - IMSI of the device (optional)
 * @returns {Promise<Object>} - Response with attachmentId
 */
async function attachDeviceToSlice(options) {
  try {
    const { sliceId, phoneNumber, imsi } = options;
    
    const deviceNumber = phoneNumber || `+999999${Math.floor(10000 + Math.random() * 90000)}`;
    const deviceImsi = imsi || Math.floor(100000000000000 + Math.random() * 900000000000000).toString();
    
    const payload = {
      device: {
        phoneNumber: deviceNumber,
        imsi: deviceImsi
      },
      customer: {
        name: 'Logi-Slice Prime Customer',
        description: 'Prime Logistics Tracking User',
        address: '123 Logistics Way',
        contact: 'logistics@example.com'
      },
      sliceId: sliceId,
      mobile_services: [
        'Voice',
        '5G-Data'
      ],
      webhook: {
        notificationUrl: `${WEBHOOK_PUBLIC_URL}/webhooks/device-attachment`,
        notificationAuthToken: uuidv4()
      }
    };
    
    const response = await deviceAttachApiClient.post('/attachments', payload);
    
    return {
      attachmentId: response.data.id,
      deviceNumber,
      deviceImsi,
      ...response.data
    };
  } catch (error) {
    console.error('Error attaching device to slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    const mockAttachId = `mock-attach-${uuidv4().slice(0, 8)}`;
    const deviceNumber = options.phoneNumber || `+999999${Math.floor(10000 + Math.random() * 90000)}`;
    
    return {
      attachmentId: mockAttachId,
      deviceNumber,
      message: `Mock device attached to slice ${options.sliceId}`
    };
  }
}

/**
 * Gets the status of a device attachment
 * @param {string} attachmentId - The attachment ID
 * @returns {Promise<Object>} - Attachment status
 */
async function getDeviceAttachmentStatus(attachmentId) {
  try {
    const response = await deviceAttachApiClient.get(`/attachments/${attachmentId}`);
    return response.data;
  } catch (error) {
    console.error('Error getting attachment status:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: attachmentId,
      status: 'ATTACHED',
      device: {
        phoneNumber: `+999999${Math.floor(10000 + Math.random() * 90000)}`
      },
      sliceId: `mock-slice-${Math.random().toString(36).substring(7)}`,
      message: 'Mock attachment status retrieved'
    };
  }
}

/**
 * Gets all device attachments
 * @returns {Promise<Array>} - List of attachments
 */
async function getAllDeviceAttachments() {
  try {
    const response = await deviceAttachApiClient.get('/attachments');
    return response.data;
  } catch (error) {
    console.error('Error getting all attachments:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      attachments: [
        { id: 'mock-attach-1', status: 'ATTACHED', sliceId: 'mock-slice-1' },
        { id: 'mock-attach-2', status: 'DETACHED', sliceId: 'mock-slice-2' }
      ],
      message: 'Mock attachments list retrieved'
    };
  }
}

/**
 * Detaches a device from a network slice
 * @param {string} attachmentId - The attachment ID
 * @returns {Promise<Object>} - Response
 */
async function detachDeviceFromSlice(attachmentId) {
  try {
    const response = await deviceAttachApiClient.delete(`/attachments/${attachmentId}`);
    return response.data;
  } catch (error) {
    console.error('Error detaching device from slice:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      message: `Mock device detached from attachment ${attachmentId}`
    };
  }
}

/**
 * -------------------------------------------------------
 * GEOFENCING APIs - Location boundary management
 * -------------------------------------------------------
 */

/**
 * Creates a geofence subscription for monitoring device location
 * @param {Object} options - Configuration options
 * @param {Array} options.routeCoordinates - Array of [lat, lon] coordinates defining the route
 * @param {string} options.phoneNumber - Phone number of the device to track
 * @param {boolean} options.initialEvent - Whether to trigger an initial event (default: true)
 * @returns {Promise<Object>} - Response with subscriptionId
 */
async function createGeofenceSubscription(options) {
  try {
    const { routeCoordinates, phoneNumber, initialEvent = true } = options;
    
    // For polygon type geofence, use the full route coordinates
    // For circle type geofence, use the first coordinate as center
    const center = routeCoordinates[0];
    
    const payload = {
      protocol: 'HTTP',
      sink: `${WEBHOOK_PUBLIC_URL}/webhooks/geofence`,
      types: [
        'org.camaraproject.geofencing-subscriptions.v0.area-entered',
        'org.camaraproject.geofencing-subscriptions.v0.area-exited'
      ],
      config: {
        subscriptionDetail: {
          device: {
            phoneNumber: phoneNumber || `+999999${Math.floor(10000 + Math.random() * 90000)}`
          },
          area: {
            areaType: 'CIRCLE',
            center: {
              latitude: center[0],
              longitude: center[1]
            },
            radius: 2000 // 2km radius around the route points
          }
        },
        initialEvent: initialEvent,
        subscriptionMaxEvents: 100,
        subscriptionExpireTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
      }
    };
    
    const response = await geofencingApiClient.post('/v0.3/subscriptions', payload);
    
    return {
      subscriptionId: response.data.id,
      ...response.data
    };
  } catch (error) {
    console.error('Error creating geofence subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    const mockSubscriptionId = `mock-geofence-${uuidv4().slice(0, 8)}`;
    
    return {
      subscriptionId: mockSubscriptionId,
      message: 'Mock geofence subscription created'
    };
  }
}

/**
 * Gets all geofence subscriptions
 * @returns {Promise<Array>} - List of geofence subscriptions
 */
async function getAllGeofenceSubscriptions() {
  try {
    const response = await geofencingApiClient.get('/v0.3/subscriptions');
    return response.data;
  } catch (error) {
    console.error('Error getting all geofence subscriptions:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      subscriptions: [
        { id: 'mock-geofence-1', status: 'ACTIVE' },
        { id: 'mock-geofence-2', status: 'EXPIRED' }
      ],
      message: 'Mock geofence subscriptions list retrieved'
    };
  }
}

/**
 * Gets a specific geofence subscription
 * @param {string} subscriptionId - The subscription ID
 * @returns {Promise<Object>} - Subscription details
 */
async function getGeofenceSubscription(subscriptionId) {
  try {
    const response = await geofencingApiClient.get(`/v0.3/subscriptions/${subscriptionId}`);
    return response.data;
  } catch (error) {
    console.error('Error getting geofence subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: subscriptionId,
      status: 'ACTIVE',
      config: {
        subscriptionDetail: {
          device: {
            phoneNumber: `+999999${Math.floor(10000 + Math.random() * 90000)}`
          },
          area: {
            areaType: 'CIRCLE',
            center: {
              latitude: 51.5074,
              longitude: -0.1278
            },
            radius: 2000
          }
        }
      },
      message: 'Mock geofence subscription retrieved'
    };
  }
}

/**
 * Deletes a geofence subscription
 * @param {string} subscriptionId - The subscription ID to delete
 * @returns {Promise<Object>} - Response
 */
async function deleteGeofenceSubscription(subscriptionId) {
  try {
    const response = await geofencingApiClient.delete(`/v0.3/subscriptions/${subscriptionId}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting geofence subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      message: `Mock geofence subscription ${subscriptionId} deleted`
    };
  }
}

/**
 * -------------------------------------------------------
 * DEVICE STATUS APIs - Device connectivity monitoring
 * -------------------------------------------------------
 */

/**
 * Gets the current connectivity status of a device
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @returns {Promise<Object>} - Connectivity status
 */
async function getDeviceConnectivityStatus(options) {
  try {
    const { phoneNumber } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      }
    };
    
    const response = await deviceStatusApiClient.post('/connectivity', payload);
    return response.data;
  } catch (error) {
    console.error('Error getting device connectivity status:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      status: 'CONNECTED',
      timestamp: new Date().toISOString(),
      connectionType: '5G',
      message: 'Mock device connectivity status retrieved'
    };
  }
}

/**
 * Gets the current roaming status of a device
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @returns {Promise<Object>} - Roaming status
 */
async function getDeviceRoamingStatus(options) {
  try {
    const { phoneNumber } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      }
    };
    
    const response = await deviceStatusApiClient.post('/roaming', payload);
    return response.data;
  } catch (error) {
    console.error('Error getting device roaming status:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      isRoaming: false,
      homeNetwork: 'Mock Operator',
      timestamp: new Date().toISOString(),
      message: 'Mock device roaming status retrieved'
    };
  }
}

/**
 * Creates a subscription for device status changes
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @param {string} options.type - Type of status to monitor ('connectivity', 'roaming')
 * @returns {Promise<Object>} - Response with subscriptionId
 */
async function createDeviceStatusSubscription(options) {
  try {
    const { phoneNumber, type = 'org.camaraproject.device-status.v0.connectivity-status' } = options;
    
    const payload = {
      subscriptionDetail: {
        device: {
          phoneNumber: phoneNumber
        },
        type: type
      },
      subscriptionExpireTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
      webhook: {
        notificationUrl: `${WEBHOOK_PUBLIC_URL}/webhooks/device-status`,
        notificationAuthToken: uuidv4()
      }
    };
    
    const response = await deviceStatusApiClient.post('/subscriptions', payload);
    
    return {
      subscriptionId: response.data.id,
      ...response.data
    };
  } catch (error) {
    console.error('Error creating device status subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    const mockSubscriptionId = `mock-device-status-${uuidv4().slice(0, 8)}`;
    
    return {
      subscriptionId: mockSubscriptionId,
      message: 'Mock device status subscription created'
    };
  }
}

/**
 * Gets all device status subscriptions
 * @returns {Promise<Array>} - List of subscriptions
 */
async function getAllDeviceStatusSubscriptions() {
  try {
    const response = await deviceStatusApiClient.get('/subscriptions');
    return response.data;
  } catch (error) {
    console.error('Error getting all device status subscriptions:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      subscriptions: [
        { id: 'mock-device-status-1', status: 'ACTIVE' },
        { id: 'mock-device-status-2', status: 'EXPIRED' }
      ],
      message: 'Mock device status subscriptions retrieved'
    };
  }
}

/**
 * Deletes a device status subscription
 * @param {string} subscriptionId - The subscription ID to delete
 * @returns {Promise<Object>} - Response
 */
async function deleteDeviceStatusSubscription(subscriptionId) {
  try {
    const response = await deviceStatusApiClient.delete(`/subscriptions/${subscriptionId}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting device status subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      message: `Mock device status subscription ${subscriptionId} deleted`
    };
  }
}

/**
 * -------------------------------------------------------
 * LOCATION APIs - Device location tracking
 * -------------------------------------------------------
 */

/**
 * Retrieves the current location of a device
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @param {number} options.maxAge - Maximum age of location data in seconds (optional)
 * @returns {Promise<Object>} - Location data
 */
async function retrieveDeviceLocation(options) {
  try {
    const { phoneNumber, maxAge = 60 } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      },
      maxAge: maxAge
    };
    
    const response = await locationApiClient.post('/retrieve', payload);
    return response.data;
  } catch (error) {
    console.error('Error retrieving device location:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response with realistic coordinates
    // Random location near London
    const latitude = 51.5074 + (Math.random() - 0.5) * 0.1;
    const longitude = -0.1278 + (Math.random() - 0.5) * 0.1;
    
    return {
      location: {
        latitude: latitude,
        longitude: longitude,
        altitude: Math.floor(Math.random() * 100),
        accuracy: Math.floor(Math.random() * 50) + 10,
        timestamp: new Date().toISOString()
      },
      message: 'Mock device location retrieved'
    };
  }
}

/**
 * Verifies if a device is within a specific area
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @param {Array} options.center - [lat, lon] coordinates of the center point
 * @param {number} options.radius - Radius in meters
 * @returns {Promise<Object>} - Verification result
 */
async function verifyDeviceLocation(options) {
  try {
    const { phoneNumber, center, radius } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      },
      area: {
        areaType: 'CIRCLE',
        center: {
          latitude: center[0],
          longitude: center[1]
        },
        radius: radius
      }
    };
    
    const response = await nacApiClient.post('/location-verification/v1/verify', payload);
    return response.data;
  } catch (error) {
    console.error('Error verifying device location:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      verificationResult: Math.random() > 0.2 ? 'DEVICE_INSIDE' : 'DEVICE_OUTSIDE',
      timestamp: new Date().toISOString(),
      message: 'Mock device location verification'
    };
  }
}

/**
 * -------------------------------------------------------
 * QUALITY OF SERVICE APIs - Network performance on-demand
 * -------------------------------------------------------
 */

/**
 * Creates a Quality of Service session for a device
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @param {string} options.qosProfile - QoS profile (e.g., 'DOWNLINK_M_UPLINK_L')
 * @param {number} options.duration - Duration in seconds
 * @returns {Promise<Object>} - Response with sessionId
 */
async function createQoSSession(options) {
  try {
    const { phoneNumber, qosProfile = 'DOWNLINK_M_UPLINK_L', duration = 3600 } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      },
      qosProfile: qosProfile,
      duration: duration,
      webhook: {
        notificationUrl: `${WEBHOOK_PUBLIC_URL}/webhooks/qos-notification`,
        notificationAuthToken: uuidv4()
      }
    };
    
    // Add server IP if provided
    if (options.serverIp) {
      payload.applicationServer = {
        ipv4Address: options.serverIp
      };
    }
    
    const response = await qosApiClient.post('/sessions', payload);
    
    return {
      sessionId: response.data.id,
      ...response.data
    };
  } catch (error) {
    console.error('Error creating QoS session:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    const mockSessionId = `mock-qos-${uuidv4().slice(0, 8)}`;
    
    return {
      sessionId: mockSessionId,
      expiryTime: new Date(Date.now() + options.duration * 1000).toISOString(),
      message: 'Mock QoS session created'
    };
  }
}

/**
 * Gets a specific QoS session
 * @param {string} sessionId - The session ID
 * @returns {Promise<Object>} - Session details
 */
async function getQoSSession(sessionId) {
  try {
    const response = await qosApiClient.get(`/sessions/${sessionId}`);
    return response.data;
  } catch (error) {
    console.error('Error getting QoS session:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: sessionId,
      status: 'ACTIVE',
      qosProfile: 'DOWNLINK_M_UPLINK_L',
      creationTime: new Date(Date.now() - 3600 * 1000).toISOString(),
      expiryTime: new Date(Date.now() + 3600 * 1000).toISOString(),
      message: 'Mock QoS session retrieved'
    };
  }
}

/**
 * Gets all QoS sessions
 * @returns {Promise<Array>} - List of sessions
 */
async function getAllQoSSessions() {
  try {
    const response = await qosApiClient.get('/sessions');
    return response.data;
  } catch (error) {
    console.error('Error getting all QoS sessions:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      sessions: [
        { id: 'mock-qos-1', status: 'ACTIVE', qosProfile: 'DOWNLINK_M_UPLINK_L' },
        { id: 'mock-qos-2', status: 'EXPIRED', qosProfile: 'DOWNLINK_H_UPLINK_M' }
      ],
      message: 'Mock QoS sessions retrieved'
    };
  }
}

/**
 * Extends the duration of a QoS session
 * @param {Object} options - Configuration options
 * @param {string} options.sessionId - The session ID
 * @param {number} options.additionalDuration - Additional duration in seconds
 * @returns {Promise<Object>} - Response
 */
async function extendQoSSessionDuration(options) {
  try {
    const { sessionId, additionalDuration } = options;
    
    const payload = {
      requestedAdditionalDuration: additionalDuration
    };
    
    const response = await qosApiClient.post(`/sessions/${sessionId}/extend`, payload);
    return response.data;
  } catch (error) {
    console.error('Error extending QoS session duration:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      id: options.sessionId,
      newExpiryTime: new Date(Date.now() + options.additionalDuration * 1000).toISOString(),
      message: 'Mock QoS session extended'
    };
  }
}

/**
 * Deletes a QoS session
 * @param {string} sessionId - The session ID
 * @returns {Promise<Object>} - Response
 */
async function deleteQoSSession(sessionId) {
  try {
    const response = await qosApiClient.delete(`/sessions/${sessionId}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting QoS session:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      message: `Mock QoS session ${sessionId} deleted`
    };
  }
}

/**
 * -------------------------------------------------------
 * CONGESTION INSIGHTS APIs - Network congestion monitoring
 * -------------------------------------------------------
 */

/**
 * Creates a subscription for network congestion insights
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @returns {Promise<Object>} - Response with subscriptionId
 */
async function createCongestionSubscription(options) {
  try {
    const { phoneNumber } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      },
      webhook: {
        notificationUrl: `${WEBHOOK_PUBLIC_URL}/webhooks/congestion-notification`,
        notificationAuthToken: uuidv4()
      },
      subscriptionExpireTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
    };
    
    const response = await congestionApiClient.post('/subscriptions', payload);
    
    return {
      subscriptionId: response.data.id,
      ...response.data
    };
  } catch (error) {
    console.error('Error creating congestion subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    const mockSubscriptionId = `mock-congestion-${uuidv4().slice(0, 8)}`;
    
    return {
      subscriptionId: mockSubscriptionId,
      message: 'Mock congestion subscription created'
    };
  }
}

/**
 * Gets the current congestion level for a device
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number of the device
 * @returns {Promise<Object>} - Congestion data
 */
async function fetchCongestionData(options) {
  try {
    const { phoneNumber } = options;
    
    const payload = {
      device: {
        phoneNumber: phoneNumber
      }
    };
    
    const response = await congestionApiClient.post('/query', payload);
    return response.data;
  } catch (error) {
    console.error('Error fetching congestion data:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response with random congestion level
    const congestionLevels = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'];
    const randomLevel = congestionLevels[Math.floor(Math.random() * congestionLevels.length)];
    
    return {
      congestionLevel: randomLevel,
      timestamp: new Date().toISOString(),
      location: {
        latitude: 51.5074 + (Math.random() - 0.5) * 0.1,
        longitude: -0.1278 + (Math.random() - 0.5) * 0.1
      },
      message: 'Mock congestion data retrieved'
    };
  }
}

/**
 * Deletes a congestion subscription
 * @param {string} subscriptionId - The subscription ID
 * @returns {Promise<Object>} - Response
 */
async function deleteCongestionSubscription(subscriptionId) {
  try {
    const response = await congestionApiClient.delete(`/subscriptions/${subscriptionId}`);
    return response.data;
  } catch (error) {
    console.error('Error deleting congestion subscription:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      message: `Mock congestion subscription ${subscriptionId} deleted`
    };
  }
}

/**
 * -------------------------------------------------------
 * POPULATION DENSITY APIs - For route risk analysis
 * -------------------------------------------------------
 */

/**
 * Query population density forecast for a specific area and time window
 * @param {Object} options - Configuration options
 * @param {Array} options.polygon - Array of coordinates defining the area
 * @param {string} options.startTime - Start time in ISO format
 * @param {string} options.endTime - End time in ISO format
 * @returns {Promise<Object>} - Population density data
 */
async function queryPopulationDensity(options) {
  try {
    const { polygon, startTime, endTime } = options;
    
    const payload = {
      area: {
        polygon: polygon.map(point => ({
          latitude: point[0],
          longitude: point[1]
        }))
      },
      timeWindow: {
        startTime,
        endTime
      }
    };
    
    const response = await populationDensityApiClient.post('/query', payload);
    return response.data;
  } catch (error) {
    console.error('Error querying population density:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response with random congestion level
    const congestionLevels = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'];
    const randomLevel = congestionLevels[Math.floor(Math.random() * congestionLevels.length)];
    
    return {
      density: Math.floor(Math.random() * 500) + 100, // people per sq km
      congestionLevel: randomLevel,
      timestamp: new Date().toISOString(),
      forecastConfidence: Math.floor(80 + Math.random() * 15) + '%',
      message: 'Mock population density data retrieved'
    };
  }
}

/**
 * -------------------------------------------------------
 * SIM SECURITY APIs - For enhanced security verification
 * -------------------------------------------------------
 */

/**
 * Check if a SIM card has been swapped recently
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number to check
 * @param {number} options.maxAge - Maximum age in seconds for the check
 * @returns {Promise<Object>} - SIM swap check result
 */
async function checkSimSwap(options) {
  try {
    const { phoneNumber, maxAge = 172800 } = options; // Default to 48 hours
    
    const payload = {
      phoneNumber,
      maxAge
    };
    
    const response = await simSecurityApiClient.post('/sim-swap-check', payload);
    return response.data;
  } catch (error) {
    console.error('Error checking SIM swap:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      phoneNumber: options.phoneNumber,
      swapped: Math.random() < 0.05, // 5% chance of being swapped
      lastSwapDate: Math.random() < 0.05 ? new Date().toISOString() : null,
      checkTimestamp: new Date().toISOString(),
      confidence: '98%',
      message: 'Mock SIM swap check completed'
    };
  }
}

/**
 * Check if a device has been swapped recently
 * @param {Object} options - Configuration options
 * @param {string} options.phoneNumber - Phone number to check
 * @param {number} options.maxAge - Maximum age in seconds for the check
 * @returns {Promise<Object>} - Device swap check result
 */
async function checkDeviceSwap(options) {
  try {
    const { phoneNumber, maxAge = 172800 } = options; // Default to 48 hours
    
    const payload = {
      phoneNumber,
      maxAge
    };
    
    const response = await simSecurityApiClient.post('/device-swap-check', payload);
    return response.data;
  } catch (error) {
    console.error('Error checking device swap:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      phoneNumber: options.phoneNumber,
      swapped: Math.random() < 0.03, // 3% chance of being swapped
      lastDeviceId: 'IMEI-' + Math.floor(100000000000000 + Math.random() * 900000000000000),
      currentDeviceId: 'IMEI-' + Math.floor(100000000000000 + Math.random() * 900000000000000),
      checkTimestamp: new Date().toISOString(),
      confidence: '96%',
      message: 'Mock device swap check completed'
    };
  }
}

/**
 * Send an SMS alert
 * @param {Object} options - Configuration options
 * @param {string} options.to - Phone number to send the alert to
 * @param {string} options.message - Alert message content
 * @returns {Promise<Object>} - SMS send result
 */
async function sendSmsAlert(options) {
  try {
    const { to, message } = options;
    
    const payload = {
      to,
      from: 'LogiSlice',
      message,
      priority: 'HIGH'
    };
    
    const response = await smsApiClient.post('/send', payload);
    return response.data;
  } catch (error) {
    console.error('Error sending SMS alert:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response
    return {
      messageId: `mock-sms-${uuidv4().slice(0, 8)}`,
      to: options.to,
      status: 'SENT',
      timestamp: new Date().toISOString(),
      message: 'Mock SMS alert sent'
    };
  }
}

/**
 * Query congestion insights for a specific location
 * @param {Object} options - Configuration options
 * @param {number} options.latitude - Latitude of the location
 * @param {number} options.longitude - Longitude of the location
 * @param {number} options.radius - Radius in meters for the query
 * @returns {Promise<Object>} - Congestion data
 */
async function queryCongestionInsights(options) {
  try {
    const { latitude, longitude, radius = 2000 } = options;
    
    const payload = {
      location: {
        latitude,
        longitude,
        radius
      }
    };
    
    const response = await congestionApiClient.post('/query', payload);
    return response.data;
  } catch (error) {
    console.error('Error querying congestion insights:', error.response?.data || error.message);
    
    // For demo purposes, return a mock response with random congestion level
    const congestionLevels = ['LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH'];
    const randomLevel = congestionLevels[Math.floor(Math.random() * congestionLevels.length)];
    
    return {
      congestion: randomLevel,
      timestamp: new Date().toISOString(),
      location: {
        latitude: options.latitude,
        longitude: options.longitude,
        radius: options.radius
      },
      message: 'Mock congestion data retrieved'
    };
  }
}

module.exports = {
  // Network slicing APIs
  createNetworkSlice,
  getNetworkSlice,
  getAllNetworkSlices,
  activateNetworkSlice,
  deactivateNetworkSlice,
  deleteNetworkSlice,
  
  // Device attachment APIs
  attachDeviceToSlice,
  getDeviceAttachmentStatus,
  getAllDeviceAttachments,
  detachDeviceFromSlice,
  
  // Geofencing APIs
  createGeofenceSubscription,
  getAllGeofenceSubscriptions,
  getGeofenceSubscription,
  deleteGeofenceSubscription,
  
  // Device status APIs
  getDeviceConnectivityStatus,
  getDeviceRoamingStatus,
  createDeviceStatusSubscription,
  getAllDeviceStatusSubscriptions,
  deleteDeviceStatusSubscription,
  
  // Location APIs
  retrieveDeviceLocation,
  verifyDeviceLocation,
  
  // Quality of Service APIs
  createQoSSession,
  getQoSSession,
  getAllQoSSessions,
  extendQoSSessionDuration,
  deleteQoSSession,
  
  // Congestion insights APIs
  createCongestionSubscription,
  fetchCongestionData,
  deleteCongestionSubscription,
  
  // Population density API (for route risk analysis)
  queryPopulationDensity,
  
  // SIM security APIs (for enhanced security)
  checkSimSwap,
  checkDeviceSwap,
  
  // SMS API (for critical alerts)
  sendSmsAlert,
  
  // Congestion insights API (for intelligent alert triage)
  queryCongestionInsights
};