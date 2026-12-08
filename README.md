# Cetak Kolej – College Printing System

A web-based printing order management system designed to simplify and organise printing requests for college students.

## Live Website

[https://college-printing.vercel.app](https://college-printing.vercel.app)

## Target User

**Fitri** – The operator responsible for managing the college's student printing service.

## Problem Statement

The printing service previously relied on WhatsApp to receive and manage student printing orders. This created several challenges:

- **Missed Orders:** Printing requests could easily get buried among other WhatsApp messages.
- **Manual Queue Management:** Organising and managing printing orders required manual effort.
- **Repeated Communication:** Students frequently had to provide the same order details multiple times, resulting in unnecessary back-and-forth communication.

## System Features

- **Customer Interface:** Allows students to access the printing service and submit printing requests.
- **Printing Order Management:** Allows the operator to manage incoming printing orders.
- **Automatic Price Calculation:** Calculates printing costs based on selected printing options.
- **Order Tracking:** Allows users to monitor printing order statuses.
- **Owner Dashboard:** Provides an interface for managing orders and shop information.
- **File Upload:** Allows students to upload documents for printing.
- **Real-Time Updates:** Uses Supabase Realtime to display order updates.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Frontend development and application framework |
| Supabase | Database, authentication, storage, and backend services |
| Vercel | Application deployment and hosting |

## Installation and Setup

### 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
```

### 2. Navigate to the Project Directory

```bash
cd college-printing-main
```

### 3. Install Dependencies

```bash
npm ci
```

### 4. Configure Environment Variables

Create a `.env.local` file in the root directory of the project.

Add the following environment variables using your Supabase project credentials:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_OWNER_USER_ID=
```

`NEXT_PUBLIC_SUPABASE_ANON_KEY` can be used instead of the publishable key.

**Important:** Keep the service role key on the server side only. Never expose it publicly or upload your `.env.local` file to GitHub.

### 5. Start the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Owner Dashboard Configuration

### 1. Create an Owner Account

Create an owner account using an email address and password through Supabase Authentication.

### 2. Configure the Owner Account

Enter the Supabase project credentials and the owner's account UUID in the `.env.local` file.

The `SUPABASE_OWNER_USER_ID` value must match the UUID of the owner account created in Supabase Authentication.

### 3. Access the Dashboard

Run the application using `npm ci` and `npm run dev`, then navigate to `/login` to access the owner login page.

### Database Requirements

The dashboard retrieves order information from the Supabase table `public.orders`, which must contain the following columns:

| Column | Description |
|---|---|
| `id` | Unique order identifier |
| `kod` | Order code |
| `nama` | Customer name |
| `status` | Current order status |
| `created_at` | Order creation timestamp |

The order status follows this sequence:

`baru` → `print` → `siap` → `selesai`

Make sure the Supabase database schema matches these requirements before connecting the dashboard.

### Order Status API

The endpoint `PATCH /api/orders/:id` accepts JSON requests to update an order's status.

Example request:

```json
{
  "status": "print"
}
```

The endpoint requires an authenticated owner session, allows the order to advance by one status step, and returns the updated order in the following format:

```json
{
  "order": {}
}
```

Repeated requests using the current status return the existing order record without advancing it further.

### Order Details and Payment Management

The owner dashboard also retrieves additional order details based on the group's database schema:

- `file_name`
- `pages`
- `copies`
- `color`
- `sides`
- `delivery`
- `blok`
- `note`
- `price`
- `paid`

The dashboard also retrieves the shop's operating status from the `shop` table, using the record with `id = 1`.

To update an order's payment status, send either of the following JSON requests to the same endpoint:

```json
{
  "paid": true
}
```

Or:

```json
{
  "paid": false
}
```

## Project Objective

The objective of Cetak Kolej is to provide a centralised platform for submitting, organising, and managing college printing orders. The system aims to reduce missed orders, minimise manual queue management, and improve communication between students and the printing service operator.

## Project Evidence

<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 56 AM" src="https://github.com/user-attachments/assets/24991130-84cf-4d42-bd33-99bb08958603" />
<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 62 AM" src="https://github.com/user-attachments/assets/4693ca1b-f670-4f4b-a475-a8aa05bf5371" />
<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 61 AM" src="https://github.com/user-attachments/assets/0cd363af-0eca-417d-b2bf-db6d76f84731" />
<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 60 AM" src="https://github.com/user-attachments/assets/64382999-63c2-42b2-a185-6951de1cdfdf" />
<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 59 AM" src="https://github.com/user-attachments/assets/27aabf9f-f0b5-4853-ac90-bf3607a71d08" />
<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 58 AM" src="https://github.com/user-attachments/assets/792e1b07-baa0-4800-967a-a3a50b8f2287" />
<img width="270" height="600" alt="WhatsApp Image 2026-12-08 at 11 44 57 AM" src="https://github.com/user-attachments/assets/665f2848-ffb7-43c8-b8b7-aac0ad436e8b" />
