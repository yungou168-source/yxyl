import { Component, ReactNode } from "react";
import Provider from "../../Service/Provider";
import { SubscriberListVM } from "./list_vm";
import React from "react";
import { IconSearchStroked } from "@douyinfe/semi-icons";
import { Icon } from "@douyinfe/semi-ui";
import { Toast } from "@douyinfe/semi-ui";
import "./list.css";
import WKApp from "../../App";
import WKSDK, { Channel, ChannelTypePerson, ChannelTypeGroup, Subscriber } from "wukongimjssdk";
import WKAvatar from "../WKAvatar";
import { Checkbox } from "@douyinfe/semi-ui/lib/es/checkbox";
import { GroupRole } from "../../Service/Const";
import MuteDurationModal from "../MuteDurationModal";

export interface SubscriberListProps {
  channel: Channel;
  canSelect?: boolean; // 是否支持多选
  disableSelectList?: string[]; // 禁选列表
  onSelect?: (items: Subscriber[]) => void;
}

export interface SubscriberListState {
  selectedList: Subscriber[];
  muteModalVisible: boolean;
  muteTargetSubscriber: Subscriber | null;
}

export class SubscriberList extends Component<
  SubscriberListProps,
  SubscriberListState
> {
  constructor(props: SubscriberListProps) {
    super(props);
    this.state = {
      selectedList: [],
      muteModalVisible: false,
      muteTargetSubscriber: null,
    };
  }

  showMuteModal = (subscriber: Subscriber) => {
    this.setState({
      muteModalVisible: true,
      muteTargetSubscriber: subscriber,
    });
  };

  closeMuteModal = () => {
    this.setState({
      muteModalVisible: false,
      muteTargetSubscriber: null,
    });
  };

  handleMuteSaved = () => {
    this.setState({
      muteModalVisible: false,
      muteTargetSubscriber: null,
    });
  };

  handleSetManager = async (subscriber: Subscriber) => {
    const { channel } = this.props;
    if (!channel) return;
    try {
      await WKApp.dataSource.channelDataSource.managerAdd(channel, [subscriber.uid]);
      Toast.success(`已设 ${subscriber.name} 为管理员`);
      WKSDK.shared().channelManager.syncSubscribes(channel);
    } catch (err: any) {
      Toast.error(err?.msg || err?.message || String(err) || "设置管理员失败");
    }
  };

  handleRemoveManager = async (subscriber: Subscriber) => {
    const { channel } = this.props;
    if (!channel) return;
    try {
      await WKApp.dataSource.channelDataSource.managerRemove(channel, [subscriber.uid]);
      Toast.success(`已取消 ${subscriber.name} 的管理员身份`);
      WKSDK.shared().channelManager.syncSubscribes(channel);
    } catch (err: any) {
      Toast.error(err?.msg || err?.message || String(err) || "取消管理员失败");
    }
  };

  onSearch = (v: string, vm: SubscriberListVM) => {
    vm.search(v);
  };

  handleScroll = (e: React.UIEvent<HTMLDivElement>, vm: SubscriberListVM) => {
    const target = e.target as HTMLDivElement;
    const offset = 200;
    if (
      target.scrollTop + target.clientHeight + offset >=
      target.scrollHeight
    ) {
      console.log("到底了");
      vm.loadMoreSubscribersIfNeed();
    }
  };

  // 获取显示名称
  getShowName = (subscriber: Subscriber) => {
    // 优先显示个人备注
    const channelInfo = WKSDK.shared().channelManager.getChannelInfo(
      new Channel(subscriber.uid, ChannelTypePerson)
    );
    if (
      channelInfo &&
      channelInfo.orgData.remark &&
      channelInfo.orgData.remark.trim() !== ""
    ) {
      return channelInfo.orgData.remark;
    }

    // 其次显示群内备注
    if (subscriber.remark && subscriber.remark.trim() !== "") {
      return subscriber.remark;
    }

    // 最后显示昵称
    return subscriber.name;
  };

  onItemClick = (subscriber: Subscriber) => {
    const { canSelect } = this.props;
    if (!canSelect) {
      WKApp.shared.baseContext.showUserInfo(subscriber.uid, this.props.channel);
      return;
    }
    this.checkItem(subscriber);
  };

  isDisableItem(id: string) {
    const { disableSelectList } = this.props;
    if (disableSelectList && disableSelectList.length > 0) {
      for (const disableSelect of disableSelectList) {
        if (disableSelect === id) {
          return true;
        }
      }
    }
    return false;
  }

  isCheckItem(item: Subscriber) {
    const { selectedList } = this.state;
    for (const selected of selectedList) {
      if (selected.uid === item.uid) {
        return true;
      }
    }
    return false;
  }

  checkItem(item: Subscriber) {
    const { selectedList } = this.state;
    const { onSelect } = this.props;
    let newSelectedList = selectedList;
    let found = -1;
    for (let index = 0; index < newSelectedList.length; index++) {
      const selected = newSelectedList[index];
      if (selected.uid === item.uid) {
        found = index;
        break;
      }
    }
    if (found >= 0) {
      newSelectedList.splice(found, 1);
    } else {
      newSelectedList = [item, ...selectedList];
    }

    this.setState({
      selectedList: newSelectedList,
    });
    if (onSelect) {
      onSelect(newSelectedList);
    }
  }

  getRoleName = (item: Subscriber) => {
    if (item.role === GroupRole.owner) {
      return "群主";
    } else if (item.role === GroupRole.manager) {
      return "管理员";
    } else {
      return "";
    }
  };

  render() {
    const { canSelect } = this.props;
    const { selectedList, muteModalVisible, muteTargetSubscriber } = this.state;
    return (
      <Provider
        create={() => {
          return new SubscriberListVM(this.props.channel);
        }}
        render={(vm: SubscriberListVM) => {
          return (
            <div
              className="wk-subscrierlist"
              onScroll={(e) => {
                this.handleScroll(e, vm);
              }}
            >
              <div className="wk-indextable-search-box">
                <div className="wk-indextable-search-icon">
                  <IconSearchStroked
                    style={{ color: "#bbbfc4", fontSize: "20px" }}
                  />
                </div>
                <div className="wk-indextable-search-input">
                  <input
                    onChange={(v) => {
                      this.onSearch(v.target.value, vm);
                    }}
                    placeholder={"搜索"}
                    ref={(rf) => {}}
                    type="text"
                    style={{ fontSize: "17px" }}
                  />
                </div>
              </div>
              <div className="wk-subscrierlist-list">
                {vm.subscribers.map((item) => {
                  return (
                    <div
                      className="wk-subscrierlist-list-item"
                      key={item.uid}
                      onClick={() => {
                        this.onItemClick(item);
                      }}
                    >
                      {canSelect ? (
                        <div className="wk-indextable-checkbox">
                          <Checkbox
                            checked={
                              this.isDisableItem(item.uid) ||
                              this.isCheckItem(item)
                            }
                            disabled={this.isDisableItem(item.uid)}
                          ></Checkbox>
                        </div>
                      ) : undefined}
                      <div className="wk-subscrierlist-item-avatar">
                        <WKAvatar src={item.avatar}></WKAvatar>
                      </div>
                      <div className="wk-subscrierlist-item-content">
                        <div className="wk-subscrierlist-item-name">
                          {this.getShowName(item)}
                        </div>
                        <div className="wk-subscrierlist-item-desc">
                          {this.getRoleName(item)}
                        </div>
                      </div>
                      {/* 禁言操作区 — 仅群聊、非多选模式显示 */}
                      {this.props.channel?.channelType === ChannelTypeGroup && !canSelect && (
                        <div className="wk-subscrierlist-item-actions">
                          {/* 管理员操作按钮区 */}
                          {vm.canRemoveManager(item) && (
                            <div
                              className="wk-subscrierlist-item-admin-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                this.handleRemoveManager(item);
                              }}
                            >
                              设为普通
                            </div>
                          )}
                          {vm.canSetAsManager(item) && (
                            <div
                              className="wk-subscrierlist-item-admin-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                this.handleSetManager(item);
                              }}
                            >
                              设为管理员
                            </div>
                          )}
                          {/* 管理员可见禁言按钮 */}
                          {vm.canMuteMember(item) && (
                            <div
                              className="wk-subscrierlist-item-mute-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                this.showMuteModal(item);
                              }}
                            >
                              <Icon svg={<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 1V10M8 13V14M5 4.5C5 3.11929 6.11929 2 7.5 2C8.88071 2 10 3.11929 10 4.5V8C10 9.38071 8.88071 10.5 7.5 10.5C6.11929 10.5 5 9.38071 5 8V4.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>} />
                            </div>
                          )}
                          {/* 被禁言成员显示禁言图标 */}
                          {vm.isMuted(item) && (
                            <div className="wk-subscrierlist-item-muted-icon">
                              <Icon svg={<svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 1V7M7 9V10M4 4C4 2.89543 4.89543 2 6 2C7.10457 2 8 2.89543 8 4V7C8 8.10457 7.10457 9 6 9C4.89543 9 4 8.10457 4 7V4Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/><path d="M2 11L12 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>} />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {/* 禁言时长选择弹窗 */}
              <MuteDurationModal
                visible={muteModalVisible}
                channel={this.props.channel}
                mode="member"
                subscriber={muteTargetSubscriber || undefined}
                onClose={this.closeMuteModal}
                onSaved={this.handleMuteSaved}
              />
            </div>
          );
        }}
      ></Provider>
    );
  }
}
