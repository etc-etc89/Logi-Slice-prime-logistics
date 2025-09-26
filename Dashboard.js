import React, { useState } from 'react';
import { Grid, Box, Paper, Typography } from '@mui/material';
import ShipmentList from './ShipmentList';
import ShipmentMap from './ShipmentMap';
import NewShipmentForm from './NewShipmentForm';
import TelemetryPanel from './TelemetryPanel';

const Dashboard = () => {
  const [formOpen, setFormOpen] = useState(false);

  return (
    <Box>
      <Grid container spacing={2}>
        {/* Left side - Shipment list and form */}
        <Grid item xs={12} md={4}>
          <Paper elevation={3} sx={{ p: 2, height: '600px', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h6">Shipments</Typography>
              <button 
                onClick={() => setFormOpen(!formOpen)}
                className="btn-primary"
              >
                {formOpen ? 'Close' : 'Add New'}
              </button>
            </Box>
            
            {formOpen ? (
              <NewShipmentForm onComplete={() => setFormOpen(false)} />
            ) : (
              <ShipmentList />
            )}
          </Paper>
        </Grid>
        
        {/* Right side - Map and telemetry */}
        <Grid item xs={12} md={8}>
          <Paper elevation={3} sx={{ p: 2, height: '400px' }}>
            <Typography variant="h6" sx={{ mb: 1 }}>Shipment Map</Typography>
            <ShipmentMap />
          </Paper>
          
          <Paper elevation={3} sx={{ p: 2, mt: 2, height: '178px' }}>
            <Typography variant="h6" sx={{ mb: 1 }}>Live Telemetry</Typography>
            <TelemetryPanel />
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;