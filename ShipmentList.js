import React from 'react';
import { Box, List, ListItem, ListItemText, Typography, Chip, CircularProgress, Button } from '@mui/material';
import { useShipment } from '../context/ShipmentContext';

const ShipmentList = () => {
  const { shipments, selectedShipment, setSelectedShipment, updateShipmentStatus } = useShipment();

  const handleStatusChange = async (shipmentId, newStatus) => {
    try {
      await updateShipmentStatus(shipmentId, newStatus);
    } catch (error) {
      console.error('Error updating shipment status:', error);
    }
  };

  if (shipments.length === 0) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <CircularProgress size={24} sx={{ mr: 1 }} />
        <Typography>Loading shipments...</Typography>
      </Box>
    );
  }

  return (
    <List sx={{ overflow: 'auto', flexGrow: 1 }}>
      {shipments.map((shipment) => (
        <ListItem 
          key={shipment.id}
          selected={selectedShipment?.id === shipment.id}
          onClick={() => setSelectedShipment(shipment)}
          sx={{ 
            mb: 1, 
            border: '1px solid #e0e0e0', 
            borderRadius: '4px',
            cursor: 'pointer',
            '&:hover': {
              backgroundColor: '#f5f5f5'
            },
            '&.Mui-selected': {
              backgroundColor: '#e3f2fd',
              '&:hover': {
                backgroundColor: '#e3f2fd'
              }
            }
          }}
        >
          <ListItemText
            primary={
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography variant="subtitle1">{shipment.name}</Typography>
                <Chip 
                  label={shipment.status} 
                  color={getStatusColor(shipment.status)}
                  size="small"
                />
              </Box>
            }
            secondary={
              <>
                <Typography variant="body2" component="span">
                  {shipment.origin} ➔ {shipment.destination}
                </Typography>
                <Box sx={{ mt: 1 }}>
                  <Typography variant="body2" component="span" sx={{ display: 'block', mb: 0.5 }}>
                    Cargo: {shipment.cargo}
                  </Typography>
                  {selectedShipment?.id === shipment.id && (
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      {getAvailableActions(shipment.status).map(action => (
                        <Button 
                          key={action.status}
                          variant="outlined"
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStatusChange(shipment.id, action.status);
                          }}
                          sx={{ textTransform: 'none' }}
                        >
                          {action.label}
                        </Button>
                      ))}
                    </Box>
                  )}
                </Box>
              </>
            }
          />
        </ListItem>
      ))}
    </List>
  );
};

const getStatusColor = (status) => {
  switch (status) {
    case 'pending':
      return 'default';
    case 'in-transit':
      return 'primary';
    case 'delayed':
      return 'warning';
    case 'delivered':
      return 'success';
    case 'cancelled':
      return 'error';
    default:
      return 'default';
  }
};

const getAvailableActions = (status) => {
  switch (status) {
    case 'pending':
      return [{ status: 'in-transit', label: 'Start Transit' }, { status: 'cancelled', label: 'Cancel' }];
    case 'in-transit':
      return [{ status: 'delivered', label: 'Mark Delivered' }, { status: 'delayed', label: 'Mark Delayed' }];
    case 'delayed':
      return [{ status: 'in-transit', label: 'Resume Transit' }, { status: 'cancelled', label: 'Cancel' }];
    case 'delivered':
      return [];
    case 'cancelled':
      return [];
    default:
      return [];
  }
};

export default ShipmentList;