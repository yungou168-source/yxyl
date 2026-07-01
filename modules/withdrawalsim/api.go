package withdrawalsim

import (
	"context"
	"math/rand"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/YiXiang/YiXiangServer/pkg/log"
	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/YiXiang/YiXiangServerLib/pkg/wkhttp"
	"go.uber.org/zap"
)

const (
	RecordsPerDay   = 200
	TotalDays       = 30
	TotalRecords    = RecordsPerDay * TotalDays
	refreshInterval = 30 * time.Minute
)

var beijingZone = time.FixedZone("CST", 8*3600)

type WithdrawalSim struct {
	ctx *config.Context
	log.Log
	db       *withdrawalDB
	pool     []*simRecord
	poolMu   sync.RWMutex
	stopChan chan struct{}
}

func New(ctx *config.Context) *WithdrawalSim {
	rand.Seed(time.Now().UnixNano())
	w := &WithdrawalSim{
		ctx:      ctx,
		Log:      log.NewTLog("WithdrawalSim"),
		db:       newWithdrawalDB(ctx),
		stopChan: make(chan struct{}),
	}
	go w.preloadAndRefresh()
	return w
}

func (w *WithdrawalSim) preloadAndRefresh() {
	w.reloadPool()
	ticker := time.NewTicker(refreshInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ticker.C:
			w.reloadPool()
		case <-w.stopChan:
			w.Info("停止定期刷新养老金模拟数据")
			return
		}
	}
}

func (w *WithdrawalSim) reloadPool() {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	records, err := w.db.LoadAllContext(ctx)
	if err != nil {
		w.Error("重新加载模拟数据失败", zap.Error(err))
		return
	}
	w.poolMu.Lock()
	w.pool = records
	w.poolMu.Unlock()
	w.Info("养老金模拟数据刷新完成", zap.Int("count", len(records)))
}

func (w *WithdrawalSim) Stop() {
	close(w.stopChan)
}

func (w *WithdrawalSim) Route(r *wkhttp.WKHttp) {
	v1 := r.Group("/v1")
	{
		v1.GET("/withdrawal/simulation/daily", w.getDailySimRecords)
		v1.GET("/withdrawal/simulation/pool", w.getAllPoolRecords)
	}
}

// GetRecentWithdrawalRecords 获取最近N条提现记录（供其他模块使用）
func (w *WithdrawalSim) GetRecentWithdrawalRecords(limit int) []WithdrawalRecord {
	w.poolMu.RLock()
	pool := w.pool
	w.poolMu.RUnlock()

	if len(pool) == 0 || limit <= 0 {
		return nil
	}

	n := limit
	if n > len(pool) {
		n = len(pool)
	}
	result := make([]WithdrawalRecord, 0, n)

	// pool 中的记录已经是按时间排序的（从早到晚）
	// 取最后 n 条就是最近的
	for i := len(pool) - n; i < len(pool); i++ {
		result = append(result, toDisplay(pool[i]))
	}

	return result
}

type simRecord struct {
	SimDate     string
	SimTime     time.Time
	RecordIndex int
	Name        string
	Gender      string
	BankName    string
	CardTail    string
	AmountText  string
	AmountValue int64
}

type Response struct {
	Code int         `json:"code"`
	Msg  string      `json:"msg"`
	Data interface{} `json:"data,omitempty"`
}

type WithdrawalRecord struct {
	Date        string `json:"date"`
	Name        string `json:"name"`
	Gender      string `json:"gender"`
	AccountTail string `json:"account_tail"`
	Amount      string `json:"amount"`
}

func (w *WithdrawalSim) transitionProgress() float64 {
	now := BeijingNow()
	today := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, beijingZone)
	todayMidnight := today.Unix()
	transitionEnd := todayMidnight + 3600

	if now.Unix() <= todayMidnight {
		return 0.0
	}
	if now.Unix() >= transitionEnd {
		return 1.0
	}
	elapsed := float64(now.Unix() - todayMidnight)
	total := float64(transitionEnd - todayMidnight)
	return elapsed / total
}

func (w *WithdrawalSim) getDailySimRecords(c *wkhttp.Context) {
	progress := w.transitionProgress()

	w.poolMu.RLock()
	pool := w.pool
	w.poolMu.RUnlock()

	if len(pool) == 0 {
		c.JSON(200, Response{Code: 0, Msg: "ok", Data: map[string]interface{}{
			"records":         []WithdrawalRecord{},
			"progress":        0.0,
			"today_count":     0,
			"yesterday_count": 0,
			"server_time":     BeijingNow().Format("2006-01-02 15:04:05"),
		}})
		return
	}

	dailyMap := make(map[string][]*simRecord)
	for _, r := range pool {
		dailyMap[r.SimDate] = append(dailyMap[r.SimDate], r)
	}

	now := BeijingNow()
	todayStr := now.Format("2006-01-02")
	yesterdayStr := now.AddDate(0, 0, -1).Format("2006-01-02")

	todayRecords := dailyMap[todayStr]
	yesterdayRecords := dailyMap[yesterdayStr]

	if len(todayRecords) == 0 {
		todayRecords = nil
	}
	if len(yesterdayRecords) == 0 {
		yesterdayRecords = nil
	}

	recordLess := func(a, b *simRecord) bool { return a.RecordIndex < b.RecordIndex }
	if len(todayRecords) > 0 {
		sort.Slice(todayRecords, func(i, j int) bool { return recordLess(todayRecords[i], todayRecords[j]) })
	}
	if len(yesterdayRecords) > 0 {
		sort.Slice(yesterdayRecords, func(i, j int) bool { return recordLess(yesterdayRecords[i], yesterdayRecords[j]) })
	}

	todayCount := int(float64(len(todayRecords)) * progress)
	if todayCount > len(todayRecords) {
		todayCount = len(todayRecords)
	}
	if todayCount < 0 {
		todayCount = 0
	}
	yesterdayCount := RecordsPerDay - todayCount
	if yesterdayCount < 0 {
		yesterdayCount = 0
	}

	result := make([]WithdrawalRecord, 0, RecordsPerDay)

	if yesterdayCount > 0 && len(yesterdayRecords) > 0 {
		end := yesterdayCount
		if end > len(yesterdayRecords) {
			end = len(yesterdayRecords)
		}
		for i := 0; i < end; i++ {
			result = append(result, toDisplay(yesterdayRecords[i]))
		}
	}

	if todayCount > 0 && len(todayRecords) > 0 {
		end := todayCount
		if end > len(todayRecords) {
			end = len(todayRecords)
		}
		for i := 0; i < end; i++ {
			result = append(result, toDisplay(todayRecords[i]))
		}
	}

	if len(result) < RecordsPerDay {
		if len(todayRecords) > 0 {
			for _, r := range todayRecords {
				if !resultHas(r, result) && len(result) < RecordsPerDay {
					result = append(result, toDisplay(r))
				}
			}
		}
		if len(result) < RecordsPerDay && len(yesterdayRecords) > 0 {
			for _, r := range yesterdayRecords {
				if !resultHas(r, result) && len(result) < RecordsPerDay {
					result = append(result, toDisplay(r))
				}
			}
		}
	}

	c.JSON(200, Response{
		Code: 0,
		Msg:  "ok",
		Data: map[string]interface{}{
			"records":         result,
			"progress":        progress,
			"today_count":     todayCount,
			"yesterday_count": len(result) - todayCount,
			"server_time":     now.Format("2006-01-02 15:04:05"),
		},
	})
}

func (w *WithdrawalSim) getAllPoolRecords(c *wkhttp.Context) {
	w.poolMu.RLock()
	pool := w.pool
	w.poolMu.RUnlock()

	records := make([]map[string]interface{}, 0, len(pool))
	for _, r := range pool {
		records = append(records, map[string]interface{}{
			"sim_date":     r.SimDate,
			"record_index": r.RecordIndex,
			"name":         r.Name,
			"gender":       r.Gender,
			"bank_name":    r.BankName,
			"card_tail":    r.CardTail,
			"amount_text":  r.AmountText,
			"amount_value": r.AmountValue,
			"sim_time":     r.SimTime.Format("2006-01-02 15:04:05"),
		})
	}

	c.JSON(200, Response{
		Code: 0,
		Msg:  "ok",
		Data: map[string]interface{}{
			"total":   len(records),
			"records": records,
		},
	})
}

func toDisplay(r *simRecord) WithdrawalRecord {
	// 正确按字符（rune）截取第一个中文字符，其余字符用 * 脱敏
	nameRunes := []rune(r.Name)
	masked := string(nameRunes[0]) + strings.Repeat("*", len(nameRunes)-1)
	return WithdrawalRecord{
		Date:        r.SimTime.Format("01-02 15:04"),
		Name:        masked,
		Gender:      r.Gender,
		AccountTail: r.CardTail,
		Amount:      r.AmountText,
	}
}

func resultHas(r *simRecord, list []WithdrawalRecord) bool {
	for _, item := range list {
		if item.Date == r.SimTime.Format("01-02 15:04") &&
			item.Name == string([]rune(r.Name)[:1])+"*" &&
			item.AccountTail == r.CardTail {
			return true
		}
	}
	return false
}
