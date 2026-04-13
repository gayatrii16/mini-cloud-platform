const express = require("express");
const Docker = require("dockerode");
const cors = require("cors");
const jwt = require("jsonwebtoken");

const app = express();
const docker = new Docker();

require("dotenv").config();
const SECRET = process.env.SECRET;

app.use(cors());
app.use(express.json());


// 🔐 AUTH MIDDLEWARE
function auth(req, res, next) {
    const token = req.headers.authorization;

    if (!token) return res.status(403).send("No token");

    try {
        jwt.verify(token, SECRET);
        next();
    } catch {
        res.status(401).send("Invalid token");
    }
}


// 🔓 LOGIN API (NO AUTH HERE)
app.post("/login", (req, res) => {
    const { username, password } = req.body;

    if (username === "admin" && password === "admin") {
        const token = jwt.sign({ user: username }, SECRET, { expiresIn: "1h" });
        res.send({ token });
    } else {
        res.status(401).send("Invalid credentials");
    }
});


// CREATE container (🔒 PROTECTED)
let port = 8081;

app.post("/create", auth, async (req, res) => {
    try {
        const container = await docker.createContainer({
            Image: "nginx",
            ExposedPorts: {
                "80/tcp": {}
            },
            HostConfig: {
                PortBindings: {
                    "80/tcp": [{ HostPort: port.toString() }]
                }
            }
        });

        await container.start();

        res.send({
            message: "Container created!",
            id: container.id,
            port: port
        });

        port++;

    } catch (err) {
        res.status(500).send(err.toString());
    }
});


// LIST containers (🔒 PROTECTED)
app.get("/containers", auth, async (req, res) => {
    const containers = await docker.listContainers({ all: true });
    res.send(containers);
});


// STOP container (🔒 PROTECTED)
app.post("/stop/:id", auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        await container.stop();
        res.send("Stopped");
    } catch (err) {
        res.status(500).send(err.toString());
    }
});


// DELETE container (🔒 PROTECTED)
app.delete("/delete/:id", auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        await container.remove();
        res.send("Deleted");
    } catch (err) {
        res.status(500).send(err.toString());
    }
});


// STATS (🔒 PROTECTED)
app.get("/stats/:id", auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);
        const stats = await container.stats({ stream: false });

        const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
        const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;

        let cpuPercent = 0;
        if (systemDelta > 0 && cpuDelta > 0) {
            cpuPercent = (cpuDelta / systemDelta) * stats.cpu_stats.online_cpus * 100;
        }

        const memoryUsage = stats.memory_stats.usage;
        const memoryLimit = stats.memory_stats.limit;
        const memoryPercent = (memoryUsage / memoryLimit) * 100;

        res.send({
            cpu: cpuPercent.toFixed(2),
            memory: (memoryUsage / 1024 / 1024).toFixed(2),
            memoryPercent: memoryPercent.toFixed(2)
        });

    } catch (err) {
        res.status(500).send(err.toString());
    }
});


// LOGS (🔒 PROTECTED)
app.get("/logs/:id", auth, async (req, res) => {
    try {
        const container = docker.getContainer(req.params.id);

        const logs = await container.logs({
            stdout: true,
            stderr: true,
            tail: 50
        });

        res.send(logs.toString());

    } catch (err) {
        res.status(500).send(err.toString());
    }
});


app.listen(3000, () => {
    console.log("🚀 Server running on port 3000");
});