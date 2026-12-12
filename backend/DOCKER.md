# Backend Docker guide

The backend image runs the production Express + Socket.IO server from `src/server.js`.
It uses Node.js 22, installs production dependencies with `npm ci`, and runs as the
unprivileged `node` user.

## Build

Run this command from the repository root:

```bash
docker build -t college-marketplace-api:local ./backend
```

## Run locally

Create `backend/.env` with the values required by your application. Do not commit
this file.

At minimum, configure:

- `MONGO_URI`
- `JWT_SECRET`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`

`REDIS_URL` is optional for the API's Redis-backed cache and queue integration.
If you use it locally with a Redis container, the URL must point to that container,
not to `127.0.0.1` from inside the API container.

Start the container:

```bash
docker run --rm --name college-marketplace-api \
  --env-file backend/.env \
  -e PORT=8080 \
  -p 8080:8080 \
  college-marketplace-api:local
```

Check the root endpoint:

```bash
curl http://localhost:8080/
```

The expected response is `Hello`.

## Cloud Run notes

Cloud Run injects the `PORT` environment variable. The server reads that value and
uses it as its listening port. Configure the required application variables in
Cloud Run's Variables & Secrets settings; do not bake credentials into the image.

Use Secret Manager for sensitive values such as database URIs, JWT secrets,
Razorpay secrets, and Cloudinary API secrets.

The sold-listing cleanup worker is a separate process
(`npm run worker:sold-cleanup`). Do not start it as part of the HTTP server command.
It requires `REDIS_URL` and database access, and should be deployed and operated
separately from the Cloud Run HTTP service if that queue is enabled.

## Notes

- MongoDB is expected to be provided externally (for example, MongoDB Atlas).
- The image does not contain a local MongoDB or Redis server.
- The existing Socket.IO online-user map and room state are process-local. A
  multi-instance deployment needs shared Socket.IO coordination (for example, a
  Redis adapter) for reliable cross-instance chat and presence.
- This Docker configuration packages the existing backend; it does not change
  application behavior or add new credentials.
