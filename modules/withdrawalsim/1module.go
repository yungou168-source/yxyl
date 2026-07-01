package withdrawalsim

import (
	"embed"
	"time"

	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/register"
)

//go:embed sql
var sqlFS embed.FS

//go:embed sql/api.yaml
var swaggerContent string

func init() {
	register.AddModule(func(ctx interface{}) register.Module {
		return register.Module{
			Name: "withdrawalsim",
			SetupAPI: func() register.APIRouter {
				return New(ctx.(*config.Context))
			},
			SQLDir:  register.NewSQLFS(sqlFS),
			Swagger: swaggerContent,
		}
	})
}

// BeijingNow 返回北京时间当前时间
func BeijingNow() time.Time {
	return time.Now().In(beijingZone)
}

// BeijingTodayStart 返回北京时间今日00:00:00的时间戳（秒）
func BeijingTodayStart() int64 {
	now := BeijingNow()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, beijingZone)
	return today.Unix()
}

// BeijingTodayEnd 返回北京时间今日23:59:59的时间戳（秒）
func BeijingTodayEnd() int64 {
	now := BeijingNow()
	today := time.Date(now.Year(), now.Month(), now.Day(), 23, 59, 59, 0, beijingZone)
	return today.Unix()
}

// DayOffset 计算指定日期相对于今天的天数偏移
// today=0, yesterday=-1, tomorrow=+1, etc.
func DayOffset(target time.Time) int {
	now := BeijingNow()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, beijingZone)
	targetDay := time.Date(target.Year(), target.Month(), target.Day(), 0, 0, 0, 0, beijingZone)
	days := int(targetDay.Sub(today).Hours() / 24)
	return days
}
