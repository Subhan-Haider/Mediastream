module.exports = {
      apps: [{
        name: "movie",
        script: "pm2-runner.cjs",
        cwd: "/var/www/storage/Websites/movie",
        env: {"NODE_ENV":"production","PORT":10080,"UVICORN_PORT":10080,"FLASK_RUN_PORT":10080,"FASTAPI_PORT":10080,"SERVER_PORT":10080,"HTTP_PORT":10080,"NODE_OPTIONS":"-r ./port-hijacker.cjs"}
      }]
    };