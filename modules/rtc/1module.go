package rtc

import (
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/register"
)

func init() {

	register.AddModule(func(ctx interface{}) register.Module {
		x := ctx.(*config.Context)
		api := New(x)
		return register.Module{
			Name: "rtc",
			SetupAPI: func() register.APIRouter {
				return api
			},
		}
	})

}
