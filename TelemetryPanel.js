import React from 'react';
import { Box, Typography, Grid, Paper, LinearProgress } from '@mui/material';
import { useShipment } from '../context/ShipmentContext';

const TelemetryPanel = () => {
  const { selectedShipment, telemetry } = useShipment();
  
  if (!selectedShipment) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Typography color="text.secondary">Select a shipment to view telemetry</Typography>
      </Box>
    );
  }
  
  const shipmentTelemetry = telemetry[selectedShipment.id];
  
  if (!shipmentTelemetry) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <Typography color="text.secondary">No telemetry data available</Typography>
      </Box>
    );
  }

  const { temperature, humidity, batteryLevel, signalStrength, speed } = shipmentTelemetry;

  return (
    <Box sx={{ height: '100%' }}>
      <Typography variant="subtitle1" gutterBottom>
        {selectedShipment.name} Telemetry
      </Typography>
      
      <Grid container spacing={2}>
        {/* Temperature */}
        <Grid item xs={6} sm={4}>
          <TelemetryCard 
            label="Temperature" 
            value={temperature ? `${temperature}°C` : 'N/A'} 
            isWarning={temperature && (
              temperature < selectedShipment.requiredTemperature - 2 || 
              temperature > selectedShipment.requiredTemperature + 2
            )}
            detail={temperature ? `Target: ${selectedShipment.requiredTemperature}°C` : ''}
          />
        </Grid>
        
        {/* Humidity */}
        <Grid item xs={6} sm={4}>
          <TelemetryCard 
            label="Humidity" 
            value={humidity ? `${humidity}%` : 'N/A'} 
          />
        </Grid>
        
        {/* Battery */}
        <Grid item xs={6} sm={4}>
          <TelemetryCard 
            label="Battery" 
            value={batteryLevel ? `${batteryLevel}%` : 'N/A'} 
            isWarning={batteryLevel && batteryLevel < 20}
            progressValue={batteryLevel}
          />
        </Grid>
        
        {/* Signal Strength */}
        <Grid item xs={6} sm={4}>
          <TelemetryCard 
            label="Signal" 
            value={signalStrength ? `${signalStrength}%` : 'N/A'} 
            isWarning={signalStrength && signalStrength < 30}
            progressValue={signalStrength}
          />
        </Grid>
        
        {/* Speed */}
        <Grid item xs={6} sm={4}>
          <TelemetryCard 
            label="Speed" 
            value={speed ? `${speed} km/h` : 'N/A'} 
          />
        </Grid>
      </Grid>
    </Box>
  );
};

const TelemetryCard = ({ label, value, isWarning = false, detail = null, progressValue = null }) => {
  return (
    <Paper 
      elevation={1} 
      sx={{ 
        p: 1, 
        height: '100%', 
        backgroundColor: isWarning ? '#fff3e0' : 'white',
        border: isWarning ? '1px solid #ffcc80' : '1px solid #e0e0e0'
      }}
    >
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      <Typography 
        variant="h6" 
        sx={{ 
          color: isWarning ? '#e65100' : 'text.primary',
          fontWeight: isWarning ? 'bold' : 'normal'
        }}
      >
        {value}
      </Typography>
      
      {progressValue !== null && (
        <LinearProgress 
          variant="determinate" 
          value={progressValue} 
          sx={{ 
            mt: 1,
            height: 6,
            borderRadius: 3,
            backgroundColor: '#e0e0e0',
            '& .MuiLinearProgress-bar': {
              backgroundColor: getProgressColor(progressValue)
            }
          }}
        />
      )}
      
      {detail && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          {detail}
        </Typography>
      )}
    </Paper>
  );
};

const getProgressColor = (value) => {
  if (value < 20) return '#f44336'; // Red
  if (value < 50) return '#ff9800'; // Orange
  return '#4caf50'; // Green
};

export default TelemetryPanel;