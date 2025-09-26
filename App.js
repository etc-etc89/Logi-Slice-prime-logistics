import React, { useEffect, useState } from 'react';
import './App.css';
import { ShipmentProvider } from './context/ShipmentContext';
import { SocketProvider } from './context/SocketContext';
import Dashboard from './components/Dashboard';
import AlertPanel from './components/AlertPanel';

function App() {
  const [connected, setConnected] = useState(false);

  return (
    <div className="App">
      <SocketProvider setConnected={setConnected}>
        <ShipmentProvider>
          <div className="app-header">
            <h1>Logi-Slice Prime</h1>
            <div className={`connection-status ${connected ? 'connected' : 'disconnected'}`}>
              {connected ? 'Connected' : 'Disconnected'}
            </div>
          </div>
          <div className="app-content">
            <Dashboard />
            <AlertPanel />
          </div>
        </ShipmentProvider>
      </SocketProvider>
    </div>
  );
}

export default App;