import React, { createContext, useState, useEffect, useContext } from 'react';
import axios from 'axios';
import { useSocket } from './SocketContext';

const ShipmentContext = createContext();

export const useShipment = () => useContext(ShipmentContext);

export const ShipmentProvider = ({ children }) => {
  const [shipments, setShipments] = useState([]);
  const [selectedShipment, setSelectedShipment] = useState(null);
  const [telemetry, setTelemetry] = useState({});
  const [alerts, setAlerts] = useState([]);
  const { socket } = useSocket();

  const backendUrl = process.env.REACT_APP_NODEJS_BACKEND_URL || 'http://localhost:5001';

  // Fetch shipments on mount
  useEffect(() => {
    fetchShipments();
  }, []);

  // Listen for socket events
  useEffect(() => {
    if (!socket) return;

    socket.on('telemetry-update', (data) => {
      setTelemetry(prev => ({
        ...prev,
        [data.shipmentId]: data
      }));
    });

    socket.on('alert', (alert) => {
      setAlerts(prev => [alert, ...prev].slice(0, 50)); // Keep last 50 alerts
    });

    socket.on('shipment-created', (newShipment) => {
      setShipments(prev => [newShipment, ...prev]);
    });

    socket.on('shipment-updated', (updatedShipment) => {
      setShipments(prev => 
        prev.map(shipment => 
          shipment.id === updatedShipment.id ? updatedShipment : shipment
        )
      );
    });

    return () => {
      socket.off('telemetry-update');
      socket.off('alert');
      socket.off('shipment-created');
      socket.off('shipment-updated');
    };
  }, [socket]);

  // Fetch shipments from API
  const fetchShipments = async () => {
    try {
      const response = await axios.get(`${backendUrl}/api/shipments`);
      setShipments(response.data);
    } catch (error) {
      console.error('Error fetching shipments:', error);
    }
  };

  // Create a new shipment
  const createShipment = async (shipmentData) => {
    try {
      const response = await axios.post(`${backendUrl}/api/shipments`, shipmentData);
      return response.data;
    } catch (error) {
      console.error('Error creating shipment:', error);
      throw error;
    }
  };

  // Update shipment status
  const updateShipmentStatus = async (shipmentId, status) => {
    try {
      const response = await axios.put(`${backendUrl}/api/shipments/${shipmentId}/status`, { status });
      return response.data;
    } catch (error) {
      console.error('Error updating shipment status:', error);
      throw error;
    }
  };

  const value = {
    shipments,
    selectedShipment,
    setSelectedShipment,
    telemetry,
    alerts,
    createShipment,
    updateShipmentStatus,
    fetchShipments
  };

  return (
    <ShipmentContext.Provider value={value}>
      {children}
    </ShipmentContext.Provider>
  );
};