package base

import (
	"embed"

	"github.com/YiXiang/YiXiangServer/modules/base/app"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/register"
)

//go:embed sql
var sqlFS embed.FS

func init() {

	register.AddModule(func(ctx interface{}) register.Module {

		return register.Module{
			SetupAPI: func() register.APIRouter {
				return app.New(ctx.(*config.Context))
			},
			SQLDir: register.NewSQLFS(sqlFS),
		}
	})
}
