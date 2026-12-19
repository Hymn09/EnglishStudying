FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
# 用户账号与进度放在 /data，部署时把持久卷挂到这里，否则重建容器会丢账号
ENV VERBA_DB=/data/verba.db
RUN mkdir -p /data
VOLUME ["/data"]
EXPOSE 8080
# 端口读 PORT 环境变量（Render 等平台会注入），本地默认 8080
CMD ["python3", "server.py", "--host", "0.0.0.0"]
