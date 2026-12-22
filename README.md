# StudentYearbook

A Node.js, Express, and MySQL app for viewing and managing student yearbook profiles.

## Requirements

- Node.js and npm
- MySQL

## Setup

1. Install the dependencies:

   ```sh
   npm install
   ```

2. Create the database and tables expected by the app:

   ```sql
   CREATE DATABASE studentyearbook;
   USE studentyearbook;

   CREATE TABLE users (
     id INT AUTO_INCREMENT PRIMARY KEY,
     username VARCHAR(255) NOT NULL UNIQUE,
     password VARCHAR(255) NOT NULL
   );

   CREATE TABLE students (
     id INT AUTO_INCREMENT PRIMARY KEY,
     name VARCHAR(255) NOT NULL,
     motto TEXT,
     profile_pic VARCHAR(255),
     created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
   );
   ```

3. If needed, update the MySQL connection settings in `app.js` to match your local MySQL host, username, password, and database.

4. Start the server:

   ```sh
   npm start
   ```

5. Open [http://localhost:3000/login](http://localhost:3000/login).

The app expects at least one account in the `users` table. The current login code compares stored passwords directly, so do not use real or reused passwords with this version; password hashing should be added before using real accounts.

## Configuration and files

- The server listens on port `3000`.
- Set `SESSION_SECRET` in the server environment to use a stable session secret. If it is unset, the app generates a random secret when it starts.
- Profile images uploaded while using the app are stored under `public/images/`. That folder is ignored by Git to keep personal images out of the public repository.
- `node_modules/` and `.env` files are also ignored by Git.
