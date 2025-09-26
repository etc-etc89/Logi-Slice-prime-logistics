import React, { useState } from 'react';
import { Box, TextField, Button, MenuItem, FormControl, InputLabel, Select, Alert } from '@mui/material';
import { useShipment } from '../context/ShipmentContext';

const NewShipmentForm = ({ onComplete }) => {
  const { createShipment } = useShipment();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    origin: '',
    destination: '',
    cargo: '',
    priority: 'standard',
    requiredTemperature: 20
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      await createShipment(formData);
      setLoading(false);
      onComplete();
    } catch (err) {
      setError(err.message || 'An error occurred while creating the shipment');
      setLoading(false);
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit} sx={{ width: '100%' }}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <TextField
        label="Shipment Name"
        name="name"
        value={formData.name}
        onChange={handleChange}
        fullWidth
        required
        margin="normal"
      />

      <TextField
        label="Origin"
        name="origin"
        value={formData.origin}
        onChange={handleChange}
        fullWidth
        required
        margin="normal"
      />

      <TextField
        label="Destination"
        name="destination"
        value={formData.destination}
        onChange={handleChange}
        fullWidth
        required
        margin="normal"
      />

      <TextField
        label="Cargo Description"
        name="cargo"
        value={formData.cargo}
        onChange={handleChange}
        fullWidth
        required
        margin="normal"
      />

      <FormControl fullWidth margin="normal">
        <InputLabel>Priority</InputLabel>
        <Select
          name="priority"
          value={formData.priority}
          onChange={handleChange}
          label="Priority"
        >
          <MenuItem value="standard">Standard</MenuItem>
          <MenuItem value="express">Express</MenuItem>
          <MenuItem value="priority">Priority</MenuItem>
        </Select>
      </FormControl>

      <TextField
        label="Required Temperature (°C)"
        name="requiredTemperature"
        type="number"
        value={formData.requiredTemperature}
        onChange={handleChange}
        fullWidth
        margin="normal"
      />

      <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
        <Button 
          type="button" 
          variant="outlined" 
          onClick={onComplete}
          disabled={loading}
        >
          Cancel
        </Button>
        <Button 
          type="submit" 
          variant="contained"
          disabled={loading}
        >
          {loading ? 'Creating...' : 'Create Shipment'}
        </Button>
      </Box>
    </Box>
  );
};

export default NewShipmentForm;