# AgriTrace X — Production Deployment & Operator Guide

AgriTrace X is an enterprise blockchain-powered agricultural supply-chain traceability platform connecting collection centers, cold storage warehouses, quality inspection laboratories, international exporters, and end consumers.

---

## 1. System Architecture

```text
               +-------------------------------------------------------+
               |            AgriTrace X React Client (Vite)            |
               |  - Role Dashboards (Admin, Collection, Warehouse,     |
               |    Inspector, Exporter)                               |
               |  - Public Consumer Passport (/trace/:batchId)         |
               +---------------------------+---------------------------+
                                           | HTTPS / REST
                                           v
               +-------------------------------------------------------+
               |               AgriTrace X Express Server              |
               |  - Multi-tenant Organization & RBAC Middleware        |
               |  - Transactional Inventory & Shipment Ledger          |
               |  - Batch Genealogy & Carton Serialization             |
               |  - Independent Inspection & Certificate Engine        |
               |  - Rate Limiting & Input Validation                   |
               +-------------+---------------------------+-------------+
                             |                           |
                             v                           v
              +----------------------------+  +----------------------------+
              |       MongoDB Atlas        |  |     Polygon Amoy PoS       |
              | - Batches & Events         |  | - Smart Contract:          |
              | - Transfers & Inventory    |  |   AgriTrace.sol            |
              | - Organizations & Users    |  | - Immutable Batch Hashes   |
              | - Inspections & Lab Certs  |  | - keccak256 Record Proofs  |
              +----------------------------+  +----------------------------+
```

---

## 2. Environment Variables

### Server Configuration (`server/.env`)
```bash
# Network & Port
PORT=5000
NODE_ENV=production
CLIENT_ORIGIN=https://app.agritrace.io,http://localhost:5173

# Database (MongoDB Atlas / Replica Set)
MONGO_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/agritrace?retryWrites=true&w=majority

# Security & JWT Sessions
JWT_SECRET=your_super_secure_random_jwt_secret_key_minimum_32_characters

# Bootstrap Administrator
ADMIN_EMAIL=admin@agritrace.io
ADMIN_PASSWORD=YourStrongAdminPassword123!

# Polygon Amoy Blockchain
AMOY_RPC_URL=https://rpc-amoy.polygon.technology
CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
BLOCKCHAIN_PRIVATE_KEY=0xYourAmoyWalletPrivateKeyHere
```

### Client Configuration (`client/.env` or build environment)
```bash
# Public API Endpoint for frontend
VITE_API_URL=https://api.agritrace.io
```
*(If left unset, the frontend dynamically defaults to `http://${window.location.hostname}:5000` for seamless local/private network evaluation).*

---

## 3. Installation & Verification

### Step 1: Install Dependencies
```bash
# Root & Contracts
npm install

# Server
cd server && npm install && cd ..

# Client
cd client && npm install && cd ..
```

### Step 2: Run Full Automated Test Suites
AgriTrace X comes with complete automated test coverage verifying all roles, transactions, security guards, and smart contracts:
```bash
# Smart Contract Tests (Solidity / Hardhat)
npm run test:contracts

# End-to-End, Security & Unit Test Suites (50 tests)
npm run test
```

### Step 3: Verify Frontend Production Build
```bash
npm run build:client
```

---

## 4. Bootstrapping the Platform

### 1. Initialize the First Administrator
Run the built-in bootstrap script to safely create the initial administrator account:
```bash
node server/scripts/createAdmin.js
```

### 2. Administrator Sets Up Organizations
Log into the Web UI (`/login`) as the Administrator:
1. Navigate to **Organizations** tab.
2. Register participating organizations:
   - Collection Center (`type: collection_center`)
   - Cold Storage Warehouse (`type: warehouse`)
   - Quality Inspection Lab (`type: laboratory`)
   - International Exporter (`type: exporter`)
3. Approve registered organizations.

### 3. Administrator Provisions Users
In the **Users & Assignments** tab:
1. Create user accounts for operational managers and operators.
2. Assign each user to their approved organization.

---

## 5. End-to-End Operational Workflow

1. **Collection Center (`/collection-center`)**:
   - Registers newly harvested batch (e.g. `APPLE001`, 1000 kg).
   - System automatically records the initial `Collected` event and initializes local inventory.
   - Anchors batch registration to Polygon Amoy blockchain.
   - Generates and prints digital QR label.
   - Dispatches a shipment (e.g. 500 kg) to Central Warehouse. Stock decrements atomically.

2. **Warehouse (`/warehouse`)**:
   - Observes incoming shipment in **Incoming Shipments**.
   - Confirms receipt via one-click acceptance or by scanning the inbound QR code.
   - System updates transfer status to `Accepted`, increments warehouse inventory, logs `Received` timeline event, and updates batch status to `At Warehouse`.
   - Dispatches stock to Exporter when requested.

3. **Quality Inspector (`/inspector`)**:
   - Accesses assigned harvest batch.
   - Conducts laboratory analysis and records verdict (`Passed`, `Conditional`, `Failed`), official quality grade (`Grade A Export Quality`), physical metrics (moisture, defects), remarks, and IPFS certificate link.
   - Automatically logs immutable `Quality Inspected` event on the public passport.

4. **Exporter (`/exporter`)**:
   - Receives warehouse shipment.
   - Navigates to **Pack into Cartons**.
   - Splits parent consignment into serialized export cartons (e.g., 50 cartons of 10 kg each).
   - Exact mass conservation is enforced: parent inventory is deducted, child cartons (`APPLE001-C01` to `C50`) are generated with explicit parent-child genealogy links.
   - Generates and prints serialized carton QR labels.

5. **Consumer / Public Passport (`/trace/:batchId`)**:
   - Open without authentication on any mobile or desktop browser.
   - Child carton scans automatically resolve parent harvest origin, full custody transfer history, independent laboratory certificates, and cryptographic Polygon Amoy blockchain verification status.

---

## 6. Security & Hardening Features

- **Session Security**: JWT authentication with 8-hour expiration. Passwords hashed with bcrypt (salt rounds = 12).
- **Rate Limiting**: Built-in sliding-window limiter on `/api/auth/login` (max 20 attempts per 15 minutes per IP) protects against credential brute-forcing.
- **Organization Isolation**: Operational users are strictly bound to their verified organizations. Outbound dispatches verify inventory sufficiency, while incoming receipts verify destination organization identity.
- **Race Condition Prevention**: Atomic `findOneAndUpdate` state transitions prevent duplicate shipment receipt or double-allocation under concurrent network requests.
- **Blockchain Key Protection**: Private keys remain strictly on the backend. Blockchain writing endpoints require authenticated operational roles.
- **Resilient RPC Handling**: The public passport gracefully handles testnet RPC timeouts, clearly distinguishing between `VERIFIED`, `UNANCHORED`, and `RPC_UNAVAILABLE` states without falsely certifying unverified records.

---

## 7. Deploying on Render (Blueprint)

This repository includes a [`render.yaml`](./render.yaml) Blueprint that provisions both services from GitHub:

1. **Backend Web Service (`agritrace-x-api`)**
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
   - Required Environment Variables:
     - `MONGO_URI` — MongoDB Atlas connection string (ensure Render IP access or `0.0.0.0/0` is allowed in Atlas Network Access)
     - `JWT_SECRET` — Auto-generated by Render Blueprint
     - `CLIENT_ORIGIN` — Your deployed frontend URL (e.g. `https://agritrace-x-web.onrender.com`, no trailing slash)
     - `AMOY_RPC_URL` — Polygon Amoy RPC URL
     - `CONTRACT_ADDRESS` — Deployed `AgriTrace` contract address
     - `BLOCKCHAIN_PRIVATE_KEY` — Signing wallet private key (contract owner)

2. **Frontend Static Site (`agritrace-x-web`)**
   - Root Directory: `client`
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Rewrite Rule: `/*` → `/index.html` (supports React Router deep links like `/trace/APPLE001`)
   - Required Environment Variable:
     - `VITE_API_URL` — Your deployed backend URL (e.g. `https://agritrace-x-api.onrender.com`, no trailing slash)

### Steps to Deploy
1. In the Render Dashboard, click **New +** → **Blueprint**.
2. Connect the GitHub repository `https://github.com/devanshumeena1/agritrace-x` (branch `master`).
3. Review the two services from `render.yaml`, supply the secret environment variables (`MONGO_URI`, `AMOY_RPC_URL`, `CONTRACT_ADDRESS`, `BLOCKCHAIN_PRIVATE_KEY`), and temporarily leave or set `CLIENT_ORIGIN` and `VITE_API_URL`.
4. After both services receive their `*.onrender.com` URLs:
   - Set `CLIENT_ORIGIN` on `agritrace-x-api` to the exact `agritrace-x-web` URL (no trailing slash).
   - Set `VITE_API_URL` on `agritrace-x-web` to the exact `agritrace-x-api` URL (no trailing slash) and trigger a **Manual Deploy** so Vite rebuilds with the API URL baked in.
5. Verify `https://<your-api>.onrender.com/api/health` returns `{"success": true, ...}` and open `https://<your-web>.onrender.com/login`.
6. Once the database is connected, run `node server/scripts/createAdmin.js` locally (with `MONGO_URI`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` in your environment) to bootstrap the first administrator account.
