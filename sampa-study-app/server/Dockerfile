FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 STUDY_BIND=0.0.0.0 STUDY_PORT=8765 STUDY_DB=/data/study.sqlite3
RUN groupadd --system --gid 10001 study && useradd --system --uid 10001 --gid study --shell /usr/sbin/nologin --no-create-home study \
    && mkdir -p /app /data && chown study:study /data && chmod 0700 /data
WORKDIR /app
COPY --chown=study:study study_server.py /app/study_server.py
USER study:study
EXPOSE 8765
VOLUME ["/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["python3", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/healthz', timeout=3).close()"]
ENTRYPOINT ["python3", "/app/study_server.py"]
