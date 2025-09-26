# Logi-Slice Prime Frontend

This is the new frontend for the Logi-Slice Prime application, a logistics management system that integrates with the Node.js and Python backends.

## Prerequisites

- Node.js (v14+)
- npm or yarn

## Getting Started

### Installation

1. Navigate to the frontend directory:
   ```
   cd d:\WEAPON\logi-slice-prime\frontend-new
   ```

2. Install dependencies:
   ```
   npm install
   ```

### Running the Application

#### Development Mode

1. Make sure the Node.js backend is running on port 5001
2. Make sure the Python backend is running on port 5002
3. Start the development server:
   ```
   npm start
   ```
4. The application will open in your default browser at [http://localhost:3000](http://localhost:3000)

#### Production Build

To create a production-optimized build:

```
npm run build
```

This will create a `build` directory with the optimized application.

### Using Docker

To build and run the frontend using Docker:

1. Build the Docker image:
   ```
   docker build -t logi-slice-prime-frontend .
   ```

2. Run the container:
   ```
   docker run -p 3000:3000 --env-file .env logi-slice-prime-frontend
   ```

3. Access the application at [http://localhost:3000](http://localhost:3000)

## Environment Variables

The frontend uses the following environment variables (defined in `.env`):

- `REACT_APP_NODEJS_BACKEND_URL`: URL of the Node.js backend (default: http://localhost:5001)
- `REACT_APP_MAPBOX_API_KEY`: API key for Mapbox (if used)
- `REACT_APP_ANALYTICS_ID`: Analytics ID (if used)
- `REACT_APP_ENABLE_DEBUG_MODE`: Enable/disable debug mode (default: false)

## Features

- Real-time shipment tracking
- Interactive map display
- Live telemetry data
- Shipment management (create, update status)
- Alert notifications