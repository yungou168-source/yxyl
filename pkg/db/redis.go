package db

import "github.com/YiXiang/YiXiangServer/pkg/redis"

func NewRedis(addr string, password string) *redis.Conn {
	return redis.New(addr, password)
}
