# QueueLess — Smart Salon Appointment & Real-Time Queue Management System

> **Master of Computer Applications (MCA) Project**  
> **Institution:** KIET Deemed to be University, Delhi-NCR, Ghaziabad  
> **Project Developers:** Rakshit Chauhan, Rohit Kumar, Ritesh Kumar Tripathi  
> **Faculty Supervisor:** Prof. Shashank Bhardwaj  

---

## 📌 Project Overview

**QueueLess** is a multi-tenant, full-stack salon appointment scheduling and live digital queue tracking platform. Built to eliminate long physical waiting lines in salons, it allows customers to discover nearby registered salons using geospatial search within 1–2 KM, browse verified service catalogues, pick open stylist time slots, reserve appointments with zero conflict, and track their position in a live queue in real time.

For salon owners, stylists, and administrators, QueueLess provides a centralized dashboard with drag-free Kanban queue boards, walk-in customer registration, automated sequential token numbering (`Q-101`, `Q-102`), stylist break exclusions, and salon business analytics.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | HTML5, CSS3 (Modern Plum/Blush/Rose/Gold Design System), Vanilla JavaScript (ES6+), Fetch API, Socket.IO Client |
| **Backend** | Node.js (v18+ / v24 LTS), Express.js 5.x |
| **Database** | MongoDB Atlas, Mongoose 9.x (GeoJSON 2dsphere spatial indexing) |
| **Real-Time Communication** | Socket.IO 4.x (Salon & Personal Token Room Isolation) |
| **Security & Auth** | JSON Web Tokens (JWT), HTTP-Only Cookies, bcryptjs (10 salt rounds), RBAC Middleware |
| **Architecture** | Centralized MVC REST API + Event-driven WebSocket Architecture |

---

## 👥 Role-Based Access Control (RBAC)

QueueLess enforces strict role-based authorization across 4 distinct roles:

1. **Customer:**
   - Geolocation-based discovery of active salons within 1 KM or 2 KM radius.
   - Dynamic service catalogue browsing with real prices and durations.
   - Intelligent slot booking with break, holiday, and conflict prevention.
   - Personal booking history and instant self-service appointment cancellation.
   - Real-time personal queue tracking with position and estimated wait time countdown.

2. **Shopkeeper (Salon Owner):**
   - Register and manage one or multiple salons with GeoJSON coordinates.
   - Real-time operations console: Call, Start, Complete, No-Show, and Cancel queue entries.
   - Rapid walk-in customer booking with auto-assigned tokens and staff selection.
   - Service menu management (Add, categorize, price, duration, delete).
   - Staff stylist management (Shift timings, lunch breaks, weekly off days).
   - Revenue and queue analytics (today’s completed services, estimated revenue, walk-in ratios).

3. **Staff (Stylist):**
   - Dedicated view for assigned appointments and chair services.
   - Update appointment and queue entry states (`in-service`, `completed`).

4. **System Administrator:**
   - Platform overview KPIs (Total users, registered salons, active appointments, live queues).
   - User account moderation (Activate / Suspend accounts).
   - Salon verification and approval workflow (`pending`, `approved`, `rejected`).

---

## 📁 System Architecture & Directory Structure

```
QueueLess/
├── client/                               # Frontend Web Application
│   ├── css/
│   │   └── style.css                     # QueueLess Design System & Theme
│   ├── js/
│   │   ├── api.js                        # Standardized Fetch API wrapper & JWT session manager
│   │   ├── discovery.js                  # Geolocation & nearby salon search engine
│   │   └── main.js                       # App bootstrap, auth bar, lookup, and home booking
│   ├── admin.html                        # Operations Dashboard (Queue, Appointments, Services, Staff, Analytics, Admin)
│   ├── auth.html                         # Unified Portal for Customer & Shopkeeper Auth
│   ├── index.html                        # Customer Landing, 1-2 KM Discovery, Menu & Booking
│   └── salon.html                        # Salon Details, Service Catalogue, Slot Picker & Live Tracker
│
├── server/                               # Backend REST API & Real-Time Engine
│   ├── config/
│   │   ├── db.js                         # Mongoose MongoDB Atlas connection manager
│   │   ├── env.js                        # Validated environment configuration
│   │   └── socket.js                     # Socket.IO room lifecycle & event broadcaster
│   ├── controllers/
│   │   ├── adminController.js            # Platform administration & moderation
│   │   ├── authController.js             # User registration, login, logout, & profile
│   │   ├── bookingController.js          # Appointment availability, booking, & cancellation
│   │   ├── queueController.js            # Live queue state, check-ins, walk-ins, & status changes
│   │   ├── salonController.js            # Salon CRUD, geospatial search, & analytics
│   │   ├── serviceController.js          # Service catalog operations
│   │   └── staffController.js            # Stylist roster & schedule management
│   ├── middleware/
│   │   ├── authMiddleware.js             # JWT verification & role authorization (restrictTo)
│   │   ├── corsMiddleware.js             # Cross-origin resource sharing configuration
│   │   ├── errorHandler.js               # Centralized global error handler
│   │   ├── notFoundHandler.js            # 404 handler for API routes
│   │   └── requestLogger.js              # HTTP request logger
│   ├── models/
│   │   ├── Appointment.js                # Slot bookings with start/end timestamps & tokens
│   │   ├── QueueEntry.js                 # Daily queue positions, wait times, & status
│   │   ├── Salon.js                      # Salon profiles with GeoJSON 2dsphere coordinates
│   │   ├── Service.js                    # Grooming & styling services
│   │   ├── Staff.js                      # Stylists with shift schedules & break intervals
│   │   ├── User.js                       # Accounts with bcrypt password hashing
│   │   └── index.js                      # Centralized model registry
│   ├── routes/
│   │   ├── adminRoutes.js                # /api/admin
│   │   ├── api.js                        # Base /api/health and /api/test
│   │   ├── authRoutes.js                 # /api/auth
│   │   ├── bookingRoutes.js              # /api/appointments
│   │   ├── queueRoutes.js                # /api/queue
│   │   ├── salonRoutes.js                # /api/salons
│   │   ├── serviceRoutes.js              # /api/services
│   │   └── staffRoutes.js                # /api/staff
│   ├── services/
│   │   ├── availabilityService.js        # Slot calculations, holiday and break collision engines
│   │   └── queueService.js               # Atomic sequential tokens, queue ordering, and wait estimations
│   ├── uploads/                          # Static uploads directory
│   ├── app.js                            # Express app pipeline assembly
│   ├── seed.js                           # Complete database seeder for demo & testing
│   ├── server.js                         # HTTP server & Socket.IO initialization
│   ├── test_booking_suite.js             # 15/15 unit & integration tests for booking & slots
│   ├── test_full_integration.js          # 7/7 comprehensive integration test suite
│   └── test_queue_suite.js               # 12/12 queue lifecycle & concurrency tests
│
├── .env.example                          # Environment variables template
├── package.json                          # Dependencies & NPM scripts
└── README.md                             # Comprehensive project documentation
```

---

## 📡 REST API Reference

### 1. Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register/customer` | Public | Register a new customer account |
| `POST` | `/api/auth/register/shopkeeper` | Public | Register a new salon shopkeeper account |
| `POST` | `/api/auth/login` | Public | Authenticate user & return JWT + cookie |
| `POST` | `/api/auth/logout` | Authenticated | Clear session cookie and invalidate token |
| `GET` | `/api/auth/me` | Authenticated | Return currently logged-in user profile |

### 2. Salons & Discovery (`/api/salons`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/salons/nearby?lat=..&lng=..&radiusKm=..` | Public | Geospatial search (1–2 KM radius) via 2dsphere |
| `GET` | `/api/salons/mine` | Shopkeeper/Admin | Retrieve all salons owned by authenticated user |
| `GET` | `/api/salons/:id` | Public | Retrieve detailed salon profile |
| `POST` | `/api/salons` | Shopkeeper/Admin | Register a new salon with GeoJSON coordinates |
| `PUT` | `/api/salons/:id` | Owner/Admin | Update salon profile, address, or hours |
| `PATCH` | `/api/salons/:id/status` | Owner/Admin | Activate or deactivate salon listing |
| `GET` | `/api/salons/:id/analytics` | Owner/Admin | Daily salon business KPIs & revenue estimation |

### 3. Services Catalogue (`/api/salons/:salonId/services`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/salons/:salonId/services` | Public | Retrieve active services catalogue for a salon |
| `POST` | `/api/salons/:salonId/services` | Owner/Admin | Add new grooming service with price & duration |
| `PUT` | `/api/services/:id` | Owner/Admin | Edit service details |
| `DELETE` | `/api/services/:id` | Owner/Admin | Soft delete/deactivate a service |

### 4. Staff Management (`/api/salons/:salonId/staff`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/salons/:salonId/staff` | Public/Staff | List staff members and stylists |
| `POST` | `/api/salons/:salonId/staff` | Owner/Admin | Add stylist with shift timings, breaks, & off days |
| `PUT` | `/api/staff/:id` | Owner/Admin | Update staff details, breaks, or services |
| `DELETE` | `/api/staff/:id` | Owner/Admin | Remove staff member |

### 5. Appointments & Slot Engine (`/api/appointments`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/salons/:salonId/availability` | Public | Calculate open time slots considering breaks & clashes |
| `POST` | `/api/appointments` | Customer | Reserve appointment slot & generate digital token |
| `GET` | `/api/appointments/mine` | Customer | Retrieve personal upcoming and past bookings |
| `GET` | `/api/salons/:salonId/appointments` | Owner/Staff | Retrieve salon appointments (filterable by date) |
| `PATCH` | `/api/appointments/:id/cancel` | Customer/Owner | Cancel appointment & advance queue |
| `PATCH` | `/api/appointments/:id/status` | Owner/Staff | Transition status (`confirmed`, `in-service`, `completed`) |

### 6. Real-Time Queue Management (`/api/queue`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/queue/:salonId/live` | Owner/Staff | Retrieve complete live salon queue board state |
| `POST` | `/api/queue/check-in/:appointmentId` | Authenticated | Check in appointment to active queue |
| `POST` | `/api/queue/:salonId/walkin` | Owner/Staff | Add walk-in customer directly to queue |
| `PATCH` | `/api/queue/entry/:id/status` | Owner/Staff | Change status (`called`, `in-progress`, `completed`, `no-show`) |
| `GET` | `/api/queue/status/:tokenNumber` | Public | Customer self-check queue position & wait time |

### 7. System Administration (`/api/admin`)
| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/admin/overview` | Admin | System-wide statistics (users, salons, bookings, queues) |
| `GET` | `/api/admin/users` | Admin | List all registered platform users |
| `PATCH` | `/api/admin/users/:id/status` | Admin | Activate or suspend user account |
| `GET` | `/api/admin/salons` | Admin | List all platform salons with approval status |
| `PATCH` | `/api/admin/salons/:id/approval` | Admin | Approve or reject salon listing |

---

## ⚡ Socket.IO Real-Time Architecture

QueueLess leverages Socket.IO rooms to guarantee low-latency synchronizations without cross-tenant data leaks:

```
[Shopkeeper / Stylist Dashboard]
          │
          │ (POST /api/queue/entry/:id/status -> status: "called")
          ▼
   [Express Controller]
          │
          │ socketConfig.emitQueueStatusChanged(...)
          ├───► Room: `salon:<salonId>` ──► All staff & shopkeeper screens update immediately
          │
          └───► Room: `token:<tokenNumber>` ──► Customer's mobile device sounds & alerts: "YOUR TURN!"
```

- **Room `salon:<salonId>`:** Broadcasts `queue:updated` containing new queue metrics and board columns whenever a customer joins, checks in, or changes status.
- **Room `token:<tokenNumber>`:** Broadcasts `queue:customer_update` to the individual customer's screen with their updated position, wait time, or call alert.

---

## 🚀 Setup & Execution Guide

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher (v24.x LTS recommended)
- **MongoDB**: MongoDB Atlas Cluster connection URI or local MongoDB daemon

### 2. Environment Configuration
Create a `.env` file in the project root (refer to `.env.example`):
```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/queueless_db?retryWrites=true&w=majority
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5000
NODE_ENV=development
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Seed the Database with Realistic Demo Data
Populate demo users, salons near KIET Ghaziabad, service catalogues, stylists, and active queue sessions:
```bash
npm run seed
```

#### Demo Logins Created by Seeder:
| Role | Email | Password | Details |
|---|---|---|---|
| **Admin** | `admin@queueless.com` | `Admin@1234` | Full platform control & salon approval |
| **Shopkeeper** | `sharma@glamour.com` | `Salon@1234` | Owner of Glamour Haven (Near KIET) |
| **Shopkeeper** | `verma@stylecraft.com` | `Salon@1234` | Owner of StyleCraft Studio (Raj Nagar) |
| **Staff Stylist** | `priya@glamour.com` | `Staff@1234` | Senior stylist at Glamour Haven |
| **Customer** | `anjali@example.com` | `Cust@1234` | Has active chair service (`Q-101`) |
| **Customer** | `rahul@example.com` | `Cust@1234` | Has waiting queue token (`Q-102`) |

### 5. Launch the Application
```bash
# Start server
npm start

# Or development watch mode
npm run dev
```

### 6. Access in Browser
- **Customer Portal & Discovery:** [http://localhost:5000/](http://localhost:5000/)
- **Salon Details & Service Catalogue:** [http://localhost:5000/salon.html](http://localhost:5000/salon.html)
- **Customer & Partner Authentication:** [http://localhost:5000/auth.html](http://localhost:5000/auth.html)
- **Operations & Management Dashboard:** [http://localhost:5000/admin.html](http://localhost:5000/admin.html)

---

## 🧪 Automated Test Verification Suites

QueueLess includes four complete automated test suites verifying 100% of core algorithms, API endpoints, multi-tenant security boundaries, and concurrency constraints (65 / 65 tests passing):

```bash
# 1. Run Complete System & Security Audit Suite (Prompt 11) - 31 Tests
npm run test:security

# 2. Run Complete Integration Suite (Prompt 10) - 7 Tests
npm test

# 3. Run Real-Time Queue & Concurrency Suite (Prompt 09) - 12 Tests
npm run test:queue

# 4. Run Booking Engine & Availability Collision Suite (Prompt 08) - 15 Tests
npm run test:booking

# 5. Run All 65 Tests Across All Suites
npm run test:all
```

### Test Suite Summary:
- **`test_security_audit_suite.js` (31/31 Passed — 100%):** Validates authentication edge-cases, duplicate registrations, token expiration, multi-tenant IDOR prevention (services, staff, salons, walk-ins), geospatial boundary validations, rate limiting bursts, NoSQL injection sanitization, file upload magic bytes validation, and password hash leakage protection.
- **`test_full_integration.js` (7/7 Passed — 100%):** Validates customer auth, shopkeeper salon registration, appointment scheduling, queue management, analytics calculation, admin moderation, and booking cancellation.
- **`test_queue_suite.js` (12/12 Passed — 100%):** Validates sequential token generation (`Q-101`, `Q-102`), check-in, walk-in registration, wait-time estimation, state transitions (`called`, `in-progress`, `completed`, `no-show`, `cancelled`), Socket.IO isolation, and rapid concurrent walk-in safety.
- **`test_booking_suite.js` (15/15 Passed — 100%):** Validates minutes-to-time conversion, holiday rejection, staff break exclusion, collision detection, double-booking prevention (HTTP 409), working-hours enforcement, and cancellation permissions.

---

## 🎓 Academic Submission Credits

- **Project:** QueueLess — Smart Salon Appointment & Queue Management System
- **Degree:** Master of Computer Applications (MCA)
- **Institution:** KIET Deemed to be University, Ghaziabad, Uttar Pradesh
- **Supervising Professor:** Prof. Shashank Bhardwaj
- **Team Members:**
  - Rakshit Chauhan
  - Rohit Kumar
  - Ritesh Kumar Tripathi
# QueueLess-SmartSalon-Appointments
