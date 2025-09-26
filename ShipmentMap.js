import React, { useEffect, useRef } from 'react';
import { Box } from '@mui/material';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useShipment } from '../context/ShipmentContext';

// Fix for missing marker icons in Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
});

// Custom marker icons
const getMarkerIcon = (status) => {
  // In a real app, you would have different icons for different statuses
  return new L.Icon({
    iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
  });
};

// Component to update map view when selected shipment changes
const MapUpdater = ({ selectedShipment, telemetry }) => {
  const map = useMap();
  
  useEffect(() => {
    if (selectedShipment && telemetry[selectedShipment.id]) {
      const { location } = telemetry[selectedShipment.id];
      if (location && location.length === 2) {
        map.setView(location, 13);
      }
    }
  }, [selectedShipment, telemetry, map]);
  
  return null;
};

const ShipmentMap = () => {
  const { shipments, selectedShipment, telemetry } = useShipment();
  const mapRef = useRef(null);
  
  // Default center location
  const defaultCenter = [40.7128, -74.0060]; // New York City
  
  return (
    <Box sx={{ height: '100%', width: '100%' }}>
      <MapContainer 
        center={defaultCenter} 
        zoom={10} 
        style={{ height: '100%', width: '100%' }}
        ref={mapRef}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        {/* Display markers for shipments with telemetry data */}
        {shipments.map(shipment => {
          const shipmentTelemetry = telemetry[shipment.id];
          if (!shipmentTelemetry || !shipmentTelemetry.location) return null;
          
          const [lat, lng] = shipmentTelemetry.location;
          return (
            <Marker 
              key={shipment.id} 
              position={[lat, lng]}
              icon={getMarkerIcon(shipment.status)}
            >
              <Popup>
                <div>
                  <strong>{shipment.name}</strong><br />
                  Status: {shipment.status}<br />
                  Cargo: {shipment.cargo}<br />
                  {shipmentTelemetry.temperature && (
                    <>Temperature: {shipmentTelemetry.temperature}°C</>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
        
        <MapUpdater selectedShipment={selectedShipment} telemetry={telemetry} />
      </MapContainer>
    </Box>
  );
};

export default ShipmentMap;