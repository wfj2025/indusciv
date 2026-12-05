.PHONY: etl etl-cached political-etl audit dev build standalone verify

etl:
	python3 etl/run_pipeline.py
	python3 etl/build_political_atlas.py

political-etl:
	python3 etl/build_political_atlas.py

etl-cached:
	python3 etl/run_pipeline.py --skip-fetch
	python3 etl/build_political_atlas.py

audit:
	python3 etl/verify_audit.py

dev:
	cd web && npm run dev -- --host 0.0.0.0 --port 5188

build:
	cd web && npm run build

standalone: build
	python3 etl/build_standalone.py

verify: etl-cached audit standalone
	@echo "IndusCiv ETL + Audit + Frontend + Standalone HTML verified."
