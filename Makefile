build:
	docker build -t yixiangserver .
push:
	docker tag yixiangserver registry.cn-shanghai.aliyuncs.com/wukongim/yixiangserver:latest
	docker push registry.cn-shanghai.aliyuncs.com/wukongim/yixiangserver:latest
deploy:
	docker build -t yixiangserver . --platform linux/amd64
	docker tag yixiangserver registry.cn-shanghai.aliyuncs.com/wukongim/yixiangserver:latest
	docker push registry.cn-shanghai.aliyuncs.com/wukongim/yixiangserver:latest
deploy-v2:
	docker build -t yixiangserver . --platform linux/amd64
	docker tag yixiangserver registry.cn-shanghai.aliyuncs.com/wukongim/yixiangserver:v2
	docker push registry.cn-shanghai.aliyuncs.com/wukongim/yixiangserver:v2

run-dev:
	docker-compose build;docker-compose up -d
stop-dev:
	docker-compose stop
env-test:
	docker-compose -f ./testenv/docker-compose.yaml up -d 