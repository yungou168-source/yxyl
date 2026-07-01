import { WKApp, WKViewQueueHeader, Provider, WKAvatar } from "@tsdaodao/base";
import React from "react";
import { Component, ReactNode, RefObject, createRef } from "react";
import "./index.css";
import { GroupSaveVM } from "./vm";
import { Button, Toast, Spin } from "@douyinfe/semi-ui";
import { IndexTableItem, ContactsSelect } from "@tsdaodao/base";
import { FinishButtonContext } from "@tsdaodao/base";

export default class GroupSave extends Component {
  contentRef: RefObject<HTMLDivElement>;
  isDown: boolean = false;
  startY: number = 0;
  currentY: number = 0;
  pullDistance: number = 0;
  isRefreshing: boolean = false;

  constructor(props: any) {
    super(props);
    this.contentRef = createRef<HTMLDivElement>();
  }

  handleTouchStart = (e: TouchEvent) => {
    this.isDown = true;
    this.startY = e.touches[0].pageY;
    this.currentY = this.startY;
    this.pullDistance = 0;
  };

  handleTouchMove = (e: TouchEvent) => {
    if (!this.isDown || this.isRefreshing) return;
    
    this.currentY = e.touches[0].pageY;
    this.pullDistance = this.currentY - this.startY;
    
    if (this.pullDistance > 0 && this.contentRef.current) {
      e.preventDefault();
      const distance = Math.min(this.pullDistance, 80);
      this.contentRef.current.style.transform = `translateY(${distance}px)`;
      this.contentRef.current.style.transition = 'none';
    }
  };

  handleTouchEnd = (vm: GroupSaveVM) => {
    if (!this.isDown) return;
    this.isDown = false;
    
    if (this.pullDistance > 50 && !this.isRefreshing) {
      this.isRefreshing = true;
      vm.refresh();
      if (this.contentRef.current) {
        this.contentRef.current.style.transform = 'translateY(50px)';
        this.contentRef.current.style.transition = 'transform 0.3s ease-out';
      }
      setTimeout(() => {
        this.isRefreshing = false;
        if (this.contentRef.current) {
          this.contentRef.current.style.transform = 'translateY(0)';
          this.contentRef.current.style.transition = 'transform 0.3s ease-out';
        }
      }, 500);
    } else {
      if (this.contentRef.current) {
        this.contentRef.current.style.transform = 'translateY(0)';
        this.contentRef.current.style.transition = 'transform 0.3s ease-out';
      }
    }
    this.pullDistance = 0;
  };

  handleScroll = () => {
    this.isDown = false;
  };

  render(): ReactNode {
    return (
      <Provider
        create={() => {
          return new GroupSaveVM();
        }}
        render={(vm: GroupSaveVM) => {
          return (
            <div className="wk-groupsave">
              <WKViewQueueHeader
                title="保存的群"
                onBack={() => {
                  WKApp.routeLeft.pop();
                }}
                action={
                  <div className="wk-viewqueueheader-content-action">
                    <button
                      className="wk-groupsave-action-btn"
                      onClick={() => {
                        vm.refresh();
                      }}
                      title="刷新"
                      disabled={vm.refreshing}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className={vm.refreshing ? "wk-groupsave-spinning" : ""}
                      >
                        <polyline points="23 4 23 10 17 10"></polyline>
                        <polyline points="1 20 1 14 7 14"></polyline>
                        <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                      </svg>
                    </button>
                    <button
                      className="wk-groupsave-action-btn"
                      onClick={() => {
                        var selectItems: IndexTableItem[];
                        var finishButtonContext: FinishButtonContext;
                        WKApp.routeLeft.push(
                          <ContactsSelect
                            showFinishButton={true}
                            onFinishButtonContext={(context) => {
                              finishButtonContext = context;
                            }}
                            onSelect={(items) => {
                              selectItems = items;
                            }}
                            showHeader={true}
                            onBack={() => {
                              WKApp.routeLeft.pop();
                            }}
                            onFinished={() => {
                              if (selectItems && selectItems.length > 0) {
                                finishButtonContext.loading(true);
                                const uids = selectItems.map((item) => item.id);
                                const names = selectItems.map((item) => item.name || "");
                                const groupName = names.slice(0, 3).join("、");
                                WKApp.dataSource.channelDataSource
                                  .createChannel(uids, groupName, names)
                                  .then(async (result) => {
                                    if (result && result.group_no) {
                                      try {
                                        await WKApp.dataSource.channelDataSource.saveGroup(result.group_no, 1);
                                        Toast.success("群创建并保存成功");
                                        vm.refresh();
                                      } catch (e) {
                                        console.error("保存群失败", e);
                                        Toast.error("保存群失败，但群已创建");
                                      }
                                    }
                                    finishButtonContext.loading(false);
                                    WKApp.routeLeft.pop();
                                  })
                                  .catch((err: any) => {
                                    Toast.error(err?.msg || err?.message || "操作失败，请检查网络或服务器状态");
                                    finishButtonContext.loading(false);
                                  });
                              }
                            }}
                          ></ContactsSelect>
                        );
                      }}
                      title="新建群"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                        <circle cx="9" cy="7" r="4"></circle>
                        <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                        <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                        <line x1="12" y1="11" x2="12" y2="17"></line>
                        <line x1="9" y1="14" x2="15" y2="14"></line>
                      </svg>
                    </button>
                  </div>
                }
              ></WKViewQueueHeader>
              
              {vm.refreshing && (
                <div className="wk-groupsave-refreshing-bar">
                  <Spin size="small"></Spin>
                  <span style={{ marginLeft: '8px' }}>刷新中...</span>
                </div>
              )}
              
              <div
                className="wk-groupsave-content"
                ref={this.contentRef}
                onTouchStart={this.handleTouchStart}
                onTouchMove={(e) => this.handleTouchMove(e as any)}
                onTouchEnd={() => this.handleTouchEnd(vm)}
                onScroll={this.handleScroll}
              >
                {vm.loading ? (
                  <div className="wk-groupsave-loading">
                    <Spin></Spin>
                    <div style={{ marginTop: '12px', color: 'var(--wk-color-text-secondary)' }}>加载中...</div>
                  </div>
                ) : vm.error ? (
                  <div className="wk-groupsave-error">
                    <div className="wk-groupsave-error-text">{vm.error}</div>
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => {
                        vm.request();
                      }}
                      style={{ marginTop: '12px' }}
                    >
                      重试
                    </Button>
                  </div>
                ) : vm.groups.length === 0 ? (
                  <div className="wk-groupsave-empty">
                    <div className="wk-groupsave-empty-icon">📋</div>
                    <div className="wk-groupsave-empty-text">暂无保存的群</div>
                    <div className="wk-groupsave-empty-hint">点击上方"新建群"创建一个群聊并保存</div>
                  </div>
                ) : (
                  <ul>
                    {vm.groups.map((g) => {
                      return (
                        <li
                          key={g.channel.channelID}
                          onClick={() => {
                            WKApp.endpoints.showConversation(g.channel);
                          }}
                        >
                          <div className="wk-groupsave-content-avatar">
                            <WKAvatar channel={g.channel} />
                          </div>
                          <div className="wk-groupsave-content-title">
                            {g.title}
                          </div>
                          <div className="wk-groupsave-content-arrow">›</div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          );
        }}
      ></Provider>
    );
  }
}
