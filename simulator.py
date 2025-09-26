import time
import random
import json
import asyncio
import threading
import requests
from datetime import datetime
import numpy as np
from typing import List, Dict, Any, Optional

class IoTSimulator:
    """
    IoT device simulator for logistics tracking.
    Simulates telemetry data for a shipment along a route.
    """
    
    def __init__(
        self,
        shipment_id: str,
        route: List[List[float]],
        required_temperature: float,
        slice_id: str,
        webhook_url: str,
        update_interval: float = 5.0,  # seconds
        duration: Optional[int] = None  # seconds, None for indefinite
    ):
        self.shipment_id = shipment_id
        self.route = route
        self.required_temperature = required_temperature
        self.slice_id = slice_id
        self.webhook_url = webhook_url
        self.update_interval = update_interval
        self.duration = duration
        
        # Internal state
        self.running = False
        self.thread = None
        self.current_position = 0
        self.route_length = len(route)
        self.anomaly_countdown = random.randint(30, 60)  # Trigger anomaly after this many updates
        
        # Create interpolated route points for smoother movement
        self.detailed_route = self._interpolate_route(route, 10)
        self.detailed_position = 0
        self.detailed_route_length = len(self.detailed_route)
    
    def _interpolate_route(self, route: List[List[float]], points_between: int) -> List[List[float]]:
        """
        Create a more detailed route by interpolating between waypoints
        """
        if len(route) < 2:
            return route
            
        detailed = []
        
        for i in range(len(route) - 1):
            start = route[i]
            end = route[i+1]
            
            # Add the start point
            detailed.append(start)
            
            # Add interpolated points
            for j in range(1, points_between + 1):
                fraction = j / (points_between + 1)
                lat = start[0] + fraction * (end[0] - start[0])
                lon = start[1] + fraction * (end[1] - start[1])
                detailed.append([lat, lon])
        
        # Add the final point
        detailed.append(route[-1])
        
        return detailed
    
    def _generate_telemetry(self) -> Dict[str, Any]:
        """
        Generate telemetry data for the current position
        """
        # Get current position
        if self.detailed_position >= self.detailed_route_length:
            self.detailed_position = self.detailed_route_length - 1
        
        current_coords = self.detailed_route[self.detailed_position]
        
        # Basic telemetry
        telemetry = {
            "shipmentId": self.shipment_id,
            "latitude": current_coords[0],
            "longitude": current_coords[1],
            "speed": random.uniform(50, 90),  # km/h
            "temperature": round(self.required_temperature + random.uniform(-0.5, 0.5), 1),  # °C
            "batteryLevel": random.randint(70, 100),  # %
            "signalStrength": random.randint(80, 100),  # %
            "sliceId": self.slice_id
        }
        
        # Simulate anomalies
        self.anomaly_countdown -= 1
        
        if self.anomaly_countdown <= 0:
            # Reset countdown
            self.anomaly_countdown = random.randint(30, 60)
            
            # Choose random anomaly type
            anomaly_type = random.choice([
                "temperature_spike",
                "signal_drop",
                "route_deviation",
                "none"  # Sometimes no anomaly
            ])
            
            if anomaly_type == "temperature_spike":
                # Temperature anomaly
                deviation = random.choice([1, 2, 3, 4, 5])
                telemetry["temperature"] = round(self.required_temperature + deviation, 1)
            
            elif anomaly_type == "signal_drop":
                # Signal strength anomaly
                telemetry["signalStrength"] = random.randint(20, 50)
            
            elif anomaly_type == "route_deviation":
                # Route deviation - add some random offset to the coordinates
                lat_offset = random.uniform(-0.05, 0.05)
                lon_offset = random.uniform(-0.05, 0.05)
                telemetry["latitude"] += lat_offset
                telemetry["longitude"] += lon_offset
        
        return telemetry
    
    def _send_telemetry(self, telemetry: Dict[str, Any]) -> None:
        """
        Send telemetry data to the webhook endpoint
        """
        try:
            response = requests.post(
                self.webhook_url,
                json=telemetry,
                headers={"Content-Type": "application/json"},
                timeout=5
            )
            
            if response.status_code != 200:
                print(f"Failed to send telemetry: {response.status_code}")
        
        except Exception as e:
            print(f"Error sending telemetry: {e}")
    
    def _simulation_loop(self) -> None:
        """
        Main simulation loop
        """
        start_time = time.time()
        
        while self.running:
            # Generate telemetry
            telemetry = self._generate_telemetry()
            
            # Send telemetry
            self._send_telemetry(telemetry)
            
            # Move to next position
            self.detailed_position += 1
            
            # Loop back to start if we reach the end
            if self.detailed_position >= self.detailed_route_length:
                self.detailed_position = 0
            
            # Check if we've reached the duration limit
            if self.duration and (time.time() - start_time) >= self.duration:
                self.running = False
                break
            
            # Sleep until next update
            time.sleep(self.update_interval)
    
    def start(self) -> None:
        """
        Start the simulation in a separate thread
        """
        if self.running:
            return
        
        self.running = True
        self.thread = threading.Thread(target=self._simulation_loop)
        self.thread.daemon = True
        self.thread.start()
        
        print(f"Started IoT simulation for shipment {self.shipment_id}")
    
    def stop(self) -> None:
        """
        Stop the simulation
        """
        self.running = False
        
        if self.thread:
            self.thread.join(timeout=5.0)
            self.thread = None
        
        print(f"Stopped IoT simulation for shipment {self.shipment_id}")


# For testing purposes
if __name__ == "__main__":
    # Example route (New Delhi to Mumbai)
    test_route = [
        [28.6139, 77.2090],  # New Delhi
        [27.1767, 78.0081],  # Agra
        [26.9124, 75.7873],  # Jaipur
        [24.5854, 73.7125],  # Udaipur
        [23.0225, 72.5714],  # Ahmedabad
        [21.1702, 72.8311],  # Surat
        [19.0760, 72.8777],  # Mumbai
    ]
    
    # Create simulator
    simulator = IoTSimulator(
        shipment_id="test-shipment-1",
        route=test_route,
        required_temperature=4.0,
        slice_id="test-slice-1",
        webhook_url="http://localhost:5001/webhook/telemetry",
        update_interval=2.0,
        duration=60  # 1 minute for testing
    )
    
    # Start simulation
    simulator.start()
    
    # Wait for simulation to finish
    try:
        while simulator.running:
            time.sleep(1)
    except KeyboardInterrupt:
        print("Stopping simulation...")
        simulator.stop()
    
    print("Simulation complete")