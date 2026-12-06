# TaskFlow — Full-Stack To-Do List & Calendar Events

A simple, responsive full-stack **To-Do List** and **Calendar & Events** web application built with **React.js (Vite)**, **Node.js + Express.js**, and **PostgreSQL**.

## Features
- **Pages & Navigation:** Sign Up (`/signup`), Sign In (`/signin`), and an authenticated navigation bar with two main tabs: **To-Do List** (`/todos`) and **Events** (`/events`).
- **Authentication:** Password hashing with `bcryptjs`, stateless JWT sessions, protected routes, and Logout.
- **To-Do Management:** Create tasks (title + description), inline edit title & description, toggle status (`ongoing` / `done`), filter by status, and delete tasks.
- **Calendar & Events:**
  - Monthly calendar view (Monday–Sunday) with previous/next month navigation and visual highlighting for today's date and dates with scheduled events.
  - Click any date (or **Add Event**) to view events for that day or open a pop-up form to create an event with title, date, start time, and end time.
  - Edit existing events, delete events with confirmation, and view all events on dates with multiple bookings without overcrowding the calendar.
  - Frontend and backend validation for required fields, ensuring end time is later than start time, and preventing overlapping events in already reserved time slots.
- **Persistent Storage:** All users, tasks, and events are stored in PostgreSQL with strict per-user data isolation.

## Technologies Used
- **Frontend:** React 18, React Router v6, Vite, custom responsive CSS
- **Backend:** Node.js, Express.js, `pg`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`
- **Database:** PostgreSQL 16
- **Containerization:** Docker, Docker Compose, Nginx

## Project Structure
```text
todolist/
├── backend/
│   ├── src/
│   │   ├── middleware/auth.js   # JWT authentication middleware
│   │   ├── routes/
│   │   │   ├── auth.js          # Sign Up, Sign In, Me, Logout
│   │   │   ├── todos.js         # Authenticated To-Do CRUD endpoints
│   │   │   └── events.js        # Authenticated Events CRUD endpoints
│   │   ├── db.js                # PostgreSQL pool & schema initialization
│   │   └── index.js             # Express server entry point
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx       # Navigation bar (To-Do List & Events tabs)
│   │   │   ├── TodoItem.jsx     # To-Do card with inline editing
│   │   │   └── EventModal.jsx   # Pop-up modal for day events & create/edit form
│   │   ├── context/AuthContext.jsx
│   │   ├── pages/
│   │   │   ├── SignInPage.jsx
│   │   │   ├── SignUpPage.jsx
│   │   │   ├── TodosPage.jsx
│   │   │   └── EventsPage.jsx   # Monthly calendar & selected day events view
│   │   ├── api.js
│   │   ├── App.jsx
│   │   └── styles.css
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

## Database Setup & Schema
Tables are created automatically when the backend starts (`initDb()` in `backend/src/db.js`), so no manual migration step is required on existing or fresh databases:
- **`users`**: Stores registered accounts (`id`, `name`, `email`, `password_hash`, `created_at`).
- **`todos`**: Stores per-user tasks (`id`, `user_id`, `title`, `description`, `status`, `created_at`, `updated_at`).
- **`events`**: Stores per-user calendar events (`id`, `user_id`, `title`, `event_date`, `start_time`, `end_time`, `created_at`, `updated_at`, with `CHECK (end_time > start_time)` and an index on `(user_id, event_date, start_time)`).

## Environment Variables
No new environment variables are required for the Calendar & Events feature.

- **Backend (`backend/.env`):** See `backend/.env.example`:
  - `PORT` (default `5000`)
  - `DATABASE_URL` (e.g., `postgresql://todolist_user:todolist_pass@localhost:5432/todolist_db`)
  - `JWT_SECRET` (required secret for signing JWT tokens)
  - `CORS_ORIGIN` (default `http://localhost:5173`)
- **Docker Compose (`.env`):** See `.env.example`:
  - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `JWT_SECRET`

## Local Setup (Windows)

### 1. Start PostgreSQL (Docker Container)
Make sure Docker Desktop is running, then run:
```powershell
docker run -d --name todolist-postgres `
  -e POSTGRES_USER=todolist_user `
  -e POSTGRES_PASSWORD=todolist_pass `
  -e POSTGRES_DB=todolist_db `
  -p 5432:5432 `
  postgres:16-alpine
```

### 2. Run the Backend (Express API)
```powershell
cd backend
copy .env.example .env
npm.cmd install
npm.cmd run dev
```
The API runs at `http://localhost:5000` (health check: `GET http://localhost:5000/api/health`).

### 3. Run the Frontend (React + Vite)
```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```
Open `http://localhost:5173` in your web browser.

### Optional: Run Everything with Docker Compose
```powershell
copy .env.example .env
docker compose up --build
```
Open `http://localhost` in your web browser.

## REST API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | API & PostgreSQL health status |
| `POST` | `/api/auth/signup` | Public | Register a new user (`name`, `email`, `password`) |
| `POST` | `/api/auth/signin` | Public | Sign in with `email` and `password` |
| `GET` | `/api/auth/me` | Bearer JWT | Get current authenticated user |
| `POST` | `/api/auth/logout` | Bearer JWT | Acknowledge logout |
| `GET` | `/api/todos` | Bearer JWT | List user's todos (optional `?status=ongoing\|done`) |
| `POST` | `/api/todos` | Bearer JWT | Create a todo (`title`, optional `description`) |
| `PATCH` | `/api/todos/:id` | Bearer JWT | Update `title`, `description`, and/or `status` |
| `DELETE` | `/api/todos/:id` | Bearer JWT | Delete a todo |
| `GET` | `/api/events` | Bearer JWT | List user's events (optional `?month=YYYY-MM` or `?date=YYYY-MM-DD`) |
| `POST` | `/api/events` | Bearer JWT | Create an event (`title`, `event_date`, `start_time`, `end_time`) |
| `PATCH` | `/api/events/:id` | Bearer JWT | Update `title`, `event_date`, `start_time`, and/or `end_time` |
| `DELETE` | `/api/events/:id` | Bearer JWT | Delete an event |

