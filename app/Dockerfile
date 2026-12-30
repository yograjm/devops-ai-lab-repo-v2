# Build this image INSIDE minikube's own Docker daemon so it never needs a
# registry (matches imagePullPolicy: Never in iac/k8s/stay-digest-deployment.yaml).
# Build from the REPO ROOT as context, not app/ -- app/src/digest.js reads
# scenarios/active.json two directories up, so this image preserves that same
# relative layout. See Section 1 of the Lab Guide for the exact commands:
#
#   eval $(minikube docker-env)
#   docker build -f app/Dockerfile -t stay-digest-service:lab .
#
# scenarios/active.json is baked in at build time only so digest.js's
# require() doesn't crash at startup -- the live cluster's pods are never
# used to exercise the four app-level scenarios (those stay local/CI-only,
# unchanged from v1); only this image's /health endpoint matters here, and
# /health doesn't read the scenario at all.
FROM node:20-alpine
WORKDIR /repo

COPY scenarios/active.json scenarios/active.json

COPY app/package.json app/package-lock.json app/
RUN cd app && npm ci --omit=dev

COPY app/src app/src
COPY app/vendor app/vendor
COPY app/stay-formatter.config.json app/stay-formatter.config.json

WORKDIR /repo/app
EXPOSE 5000
CMD ["node", "src/index.js"]
