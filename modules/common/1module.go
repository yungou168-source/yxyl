package common

import (
	"embed"
	"io/ioutil"

	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/register"
)

//go:embed sql
var sqlFS embed.FS

//go:embed swagger/api.yaml
var swaggerContent string

//go:embed assets/swagger/swagger.json
var swaggerJSON []byte

func init() {
	register.AddModule(func(ctx interface{}) register.Module {
		return register.Module{
			Name: "common",
			SetupAPI: func() register.APIRouter {
				apiHTML, _ := ioutil.ReadFile("/home/assets/api.html")
				return New(ctx.(*config.Context), swaggerJSON, apiHTML)
			},
			SQLDir:  register.NewSQLFS(sqlFS),
			Swagger: swaggerContent,
		}
	})

	register.AddModule(func(ctx interface{}) register.Module {
		return register.Module{
			SetupAPI: func() register.APIRouter {
				return NewManager(ctx.(*config.Context))
			},
		}
	})
}
