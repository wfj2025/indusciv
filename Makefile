.PHONY: etl etl-cached dev build verify

etl:
	python3 etl/run_pipeline.py

etl-cached:
	python3 etl/run_pipeline.py --skip-fetch

dev:
	cd web && npm run dev -- --host 0.0.0.0 --port 5173

build:
	cd web && npm run build

verify: etl-cached build
	@echo "IndusCiv ETL + Frontend production build verified."
