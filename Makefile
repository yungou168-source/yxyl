build:
	docker build -t yixiangmanager .
deploy:
	docker build -t yixiangmanager  .
	docker tag yixiangmanager registry.cn-shanghai.aliyuncs.com/wukongim/yixiangmanager:latest
	docker push registry.cn-shanghai.aliyuncs.com/wukongim/yixiangmanager:latest