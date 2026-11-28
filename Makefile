.PHONY: etl etl-cached dev build standalone verify

etl:
	python3 etl/run_pipeline.py

etl-cached:
	python3 etl/run_pipeline.py --skip-fetch

dev:
	cd web && npm run dev -- --host 0.0.0.0 --port 5173

build:
	cd web && npm run build

standalone: build
	python3 etl/build_standalone.py

verify: etl-cached standalone
	@echo "IndusCiv ETL + Frontend + Standalone HTML verified."
