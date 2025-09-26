import React from 'react';
import { useShipment } from '../context/ShipmentContext';
import { Box, Typography, Paper, Alert } from '@mui/material';

const AlertPanel = () => {
  const { alerts } = useShipment();

  return (
    <Paper 
      elevation={3} 
      sx={{ 
        mt: 2, 
        p: 2, 
        maxHeight: '200px', 
        overflow: 'auto', 
        backgroundColor: '#f8f9fa' 
      }}
    >
      <Typography variant="h6" sx={{ mb: 1 }}>Alerts & Notifications</Typography>
      
      {alerts.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 2 }}>
          <Typography color="text.secondary">No alerts at this time</Typography>
        </Box>
      ) : (
        alerts.map((alert, index) => (
          <Alert 
            key={index} 
            severity={getSeverity(alert)}
            sx={{ mb: 1 }}
          >
            {alert.message}
          </Alert>
        ))
      )}
    </Paper>
  );
};

// Function to determine alert severity
const getSeverity = (alert) => {
  if (alert.event === 'critical' || alert.event === 'CRITICAL') return 'error';
  if (alert.event === 'warning' || alert.event === 'WARNING') return 'warning';
  if (alert.event === 'info' || alert.event === 'INFO') return 'info';
  return 'info';
};

export default AlertPanel;