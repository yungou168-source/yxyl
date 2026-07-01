package user

import (
	"embed"
	"fmt"
	"strings"

	"github.com/YiXiang/YiXiangServerLib/common"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/model"
	"github.com/YiXiang/YiXiangServerLib/pkg/register"
	"github.com/YiXiang/YiXiangServer/modules/source"
	"github.com/pkg/errors"
	"go.uber.org/zap"
)

//go:embed sql
var sqlFS embed.FS

//go:embed swagger/api.yaml
var swaggerContent string

//go:embed swagger/friend.yaml
var friendSwaggerContent string

// 全局邀请码DB引用，供source包使用
var globalInviteCodeDB *inviteCodeDB

func init() {

	// ====================== 注册用户模块 ======================
	register.AddModule(func(ctx interface{}) register.Module {
		x := ctx.(*config.Context)
		api := New(x)
		return register.Module{
			Name: "user",
			SetupAPI: func() register.APIRouter {
				return api
			},
			Swagger: swaggerContent,
			SQLDir:  register.NewSQLFS(sqlFS),
			IMDatasource: register.IMDatasource{
				SystemUIDs: func() ([]string, error) {
					users, err := api.userService.GetUsersWithCategories([]string{CategoryCustomerService, CategorySystem})
					if err != nil {
						return nil, err
					}
					uids := make([]string, 0, len(users))
					if len(users) > 0 {
						for _, user := range users {
							uids = append(uids, user.UID)
						}
					}
					return uids, nil
				},
			},
			BussDataSource: register.BussDataSource{
				ChannelGet: func(channelID string, channelType uint8, loginUID string) (*model.ChannelResp, error) {
					if channelType != common.ChannelTypePerson.Uint8() {
						return nil, register.ErrDatasourceNotProcess
					}
					userDetailResp, err := api.userService.GetUserDetail(channelID, loginUID)
					if err != nil {
						return nil, err
					}
					if userDetailResp == nil {
						api.Error("用户不存在！", zap.String("channel_id", channelID))
						return nil, errors.New("用户不存在！")
					}
					return newChannelRespWithUserDetailResp(userDetailResp), nil
				},
				GetDevice: func(ids []int64) ([]*model.DeviceResp, error) {
					list, err := api.deviceDB.queryDevicesWithIds(ids)
					if err != nil {
						return nil, err
					}
					if len(list) == 0 {
						return nil, nil
					}
					result := make([]*model.DeviceResp, 0, len(list))
					for _, device := range list {
						result = append(result, &model.DeviceResp{
							ID:          device.Id,
							UID:         device.UID,
							DeviceID:    device.DeviceID,
							DeviceName:  device.DeviceName,
							DeviceModel: device.DeviceModel,
						})
					}
					return result, nil
				},
				GetInviteCode: func(inviteCode string) (*model.Invite, error) {
					inviteCodeModel, err := api.inviteCodeDB.QueryByCode(inviteCode)
					if err != nil {
						return nil, err
					}
					if inviteCodeModel == nil || inviteCodeModel.InviteCode == "" {
						return nil, nil
					}
					// 检查邀请码是否启用
					if inviteCodeModel.Status != 1 {
						return nil, errors.New("邀请码已禁用")
					}
					// 检查使用次数
					if inviteCodeModel.MaxCount != -1 && inviteCodeModel.UsedCount >= inviteCodeModel.MaxCount {
						return nil, errors.New("邀请码已用完")
					}
					return &model.Invite{
						InviteCode: inviteCodeModel.InviteCode,
						Uid:        inviteCodeModel.UID,
						Vercode:    inviteCodeModel.InviteCode + "@" + fmt.Sprintf("%d", common.InvitationCode),
					}, nil
				},
			},
		}
	})

	// ====================== 注册好友模块 ======================
	register.AddModule(func(ctx interface{}) register.Module {
		api := NewFriend(ctx.(*config.Context))
		return register.Module{
			Name: "friend",
			SetupAPI: func() register.APIRouter {
				return api
			},
			Swagger: friendSwaggerContent,
			IMDatasource: register.IMDatasource{
				HasData: func(channelID string, channelType uint8) register.IMDatasourceType {
					if channelType == common.ChannelTypePerson.Uint8() {
						return register.IMDatasourceTypeWhitelist
					}
					return register.IMDatasourceTypeNone
				},
				Whitelist: func(channelID string, channelType uint8) ([]string, error) {
					friends, err := api.userService.GetFriends(channelID)
					if err != nil {
						return nil, err
					}
					firendUIDs := make([]string, 0, len(friends))
					if len(friends) > 0 {
						for _, friend := range friends {
							if friend.IsAlone == 0 {
								firendUIDs = append(firendUIDs, friend.UID)
							}
						}
					}
					return firendUIDs, nil
				},
			},
			BussDataSource: register.BussDataSource{
				GetFriends: func(uid string) ([]*model.FriendResp, error) {
					friends, err := api.userService.GetFriends(uid)
					if err != nil {
						return nil, err
					}
					list := make([]*model.FriendResp, 0, len(friends))
					for _, friend := range friends {
						list = append(list, &model.FriendResp{
							Remark:  friend.Remark,
							ToUID:   friend.UID,
							IsAlone: friend.IsAlone,
						})
					}
					return list, nil
				},
			},
		}
	})

	// ====================== 注册用户管理模块 ======================
	register.AddModule(func(ctx interface{}) register.Module {
		x := ctx.(*config.Context)
		// 初始化全局邀请码DB供source包使用
		globalInviteCodeDB = newInviteCodeDB(x)
		// 注册邀请码来源提供者
		source.SetInviteCodeProvide(inviteCodeProvider{})

		return register.Module{
			Name: "user_manager",
			SetupAPI: func() register.APIRouter {
				return NewManager(x)
			},
		}
	})

}

// inviteCodeProvider 邀请码来源提供者实现
type inviteCodeProvider struct{}

func (p inviteCodeProvider) InviteCoceIsExist(code string) (bool, error) {
	if globalInviteCodeDB == nil {
		return false, errors.New("邀请码服务未初始化")
	}
	// 截取邀请码部分（去掉@后缀）
	inviteCode := code
	if idx := strings.Index(code, "@"); idx > 0 {
		inviteCode = code[:idx]
	}
	inviteCodeModel, err := globalInviteCodeDB.QueryByCode(inviteCode)
	if err != nil {
		return false, err
	}
	if inviteCodeModel == nil || inviteCodeModel.InviteCode == "" {
		return false, nil
	}
	if inviteCodeModel.Status != 1 {
		return false, errors.New("邀请码已禁用")
	}
	if inviteCodeModel.MaxCount != -1 && inviteCodeModel.UsedCount >= inviteCodeModel.MaxCount {
		return false, errors.New("邀请码已用完")
	}
	return true, nil
}

// newChannelRespWithUserDetailResp 根据用户详情创建频道响应
func newChannelRespWithUserDetailResp(userDetailResp *UserDetailResp) *model.ChannelResp {
	resp := &model.ChannelResp{}
	resp.Channel.ChannelID = userDetailResp.UID
	resp.Channel.ChannelType = uint8(common.ChannelTypePerson)
	resp.Name = userDetailResp.Name
	resp.Remark = userDetailResp.Remark
	resp.Logo = fmt.Sprintf("users/%s/avatar", userDetailResp.UID)
	resp.Follow = userDetailResp.Follow
	resp.Status = 1 // 1v1 频道正常状态（避免客户端误判为封禁）
	resp.Receipt = userDetailResp.Receipt
	resp.Stick = userDetailResp.Top
	resp.Extra = map[string]interface{}{
		"short_no": userDetailResp.ShortNo,
	}
	return resp
}

// UpdateChannelRespWithUserDetailResp 更新已有频道响应中的用户详情
func UpdateChannelRespWithUserDetailResp(resp *model.ChannelResp, userDetailResp *UserDetailResp) {
	resp.Name = userDetailResp.Name
	resp.Remark = userDetailResp.Remark
	resp.Logo = fmt.Sprintf("users/%s/avatar", userDetailResp.UID)
	resp.Follow = userDetailResp.Follow
	resp.Status = 1 // 1v1 频道正常状态
	resp.Receipt = userDetailResp.Receipt
	resp.Stick = userDetailResp.Top
	resp.Extra = map[string]interface{}{
		"short_no": userDetailResp.ShortNo,
	}
}
