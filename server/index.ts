import app from "./app";

const PORT = Number(process.env.API_PORT) || 3001;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`API server running on port ${PORT}`);
});
