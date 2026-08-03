# Propiox CRM/ERP Backend — MySQL

This is the MySQL-based backend for the Propiox CRM/ERP application.

## Prerequisites

- Node.js 18+
- MySQL 8.0+

## Setup

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Configure Environment

Copy the example environment file and update with your MySQL credentials:

```bash
cp .env.example .env
```

Edit `.env` with your database configuration:

```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=propiox_crm
DB_PORT=3306

JWT_SECRET=your-super-secret-jwt-key
```

### 3. Setup Database

Run the database setup script to create tables and seed default data:

```bash
npm run setup
```

This will:
- Create the database if it doesn't exist
- Create all required tables
- Insert default admin user, currencies, taxes, and payment modes

Then add columns for OTP / Google login on existing databases:

```bash
npm run migrate:auth
```

This adds `phone` and `google_id` on `admins` and seeds default admin phone when missing. Configure **FAST2SMS_*** and **GOOGLE_*** in `.env` (see `.env.example`).

### 4. Start the Server

Development mode (with auto-restart):
```bash
npm run dev
```

Production mode:
```bash
npm start
```

The server will start at `http://localhost:8888`

## Default Admin Credentials

- Email: `admin@Propiox.com`
- Password: `admin123`
- Mobile OTP login uses Fast2SMS (see `.env.example`)

## API Endpoints

### Authentication

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/login` | Login (email + password) |
| POST | `/api/auth/otp/send` | Send SMS OTP via Fast2SMS |
| GET | `/api/auth/otp/lookup` | Whether mobile is registered |
| POST | `/api/auth/otp/verify` | Verify OTP; creates account for new users |
| GET | `/api/auth/google` | Start Google OAuth |
| GET | `/api/auth/google/callback` | Google OAuth callback |
| POST | `/api/register` | Register new account |
| POST | `/api/logout` | Logout |
| GET | `/api/verify/:userId/:token` | Verify email |
| POST | `/api/forgetpassword` | Request password reset |
| POST | `/api/resetpassword` | Reset password with token |
| GET | `/api/profile` | Get current user profile |
| PATCH | `/api/profile/update` | Update profile |

### CRUD Operations (for all entities)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/:entity/create` | Create new record |
| GET | `/api/:entity/read/:id` | Get single record |
| PATCH | `/api/:entity/update/:id` | Update record |
| DELETE | `/api/:entity/delete/:id` | Delete record (soft delete) |
| GET | `/api/:entity/list` | List with pagination |
| GET | `/api/:entity/listAll` | List all records |
| GET | `/api/:entity/search` | Search records |
| GET | `/api/:entity/filter` | Filter records |
| GET | `/api/:entity/summary` | Get summary stats |

### Supported Entities

- `admin` - System administrators
- `client` / `customer` - Customers
- `lead` - Sales leads
- `employee` - Employees
- `invoice` - Invoices
- `quote` - Quotes/Estimates
- `payment` - Payments
- `taxes` - Tax rates
- `currency` - Currencies
- `paymentMode` - Payment methods
- `order` - Orders
- `inventory` - Inventory items
- `setting` - Application settings

### Special Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/quote/convert/:id` | Convert quote to invoice |
| POST | `/api/:entity/mail` | Send email for entity |
| PATCH | `/api/:entity/upload/:id` | Upload file for entity |
| PATCH | `/api/setting/updateBySettingKey/:key` | Update setting by key |
| PATCH | `/api/setting/updateManySetting` | Update multiple settings |

## Database Schema

The MySQL schema includes the following tables:

- `admins` - User accounts with roles
- `customers` - Customer/client information
- `leads` - Sales leads
- `employees` - Employee records
- `invoices` - Invoice headers
- `invoice_items` - Invoice line items
- `quotes` - Quote headers
- `quote_items` - Quote line items
- `payments` - Payment records
- `taxes` - Tax configurations
- `currencies` - Currency settings
- `payment_modes` - Payment method options
- `orders` - Order records
- `inventory` - Inventory items
- `settings` - Application settings

## Features

- Compatible with the Propiox CRM frontend
- JWT-based authentication with HTTP-only cookies
- Role-based access control (owner, admin, manager, employee, create_only, read_only)
- Soft delete for data recovery
- File upload support for profile photos, logos, and documents
- Pagination and search across all entities
- Invoice/Quote item management with automatic total calculations
- Quote to Invoice conversion
- Payment tracking with automatic invoice status updates

## Security Features

- Password hashing with bcrypt
- JWT tokens with configurable expiration
- HTTP-only cookies for token storage
- CORS configuration
- Input validation
- SQL injection protection via parameterized queries

## Directory Structure

```
backend/
├── src/
│   ├── app.js              # Express application entry point
│   ├── config/
│   │   └── database.js     # MySQL connection pool
│   ├── middleware/
│   │   └── auth.js         # Authentication middleware
│   ├── models/
│   │   ├── BaseModel.js    # Base model with common CRUD
│   │   ├── Admin.js        # Admin model with auth methods
│   │   └── index.js        # All entity models
│   ├── routes/
│   │   ├── authRoutes.js   # Authentication routes
│   │   ├── crudRoutes.js   # Generic CRUD routes
│   │   └── settingsRoutes.js # Settings management
│   └── setup/
│       ├── schema.sql      # Database schema
│       └── setupDatabase.js # Setup script
├── uploads/                # Uploaded files storage
├── .env.example           # Environment template
├── package.json
└── README.md
```

