package withdrawalsim

import (
	"context"
	"time"

	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/gocraft/dbr/v2"
)

// withdrawalDB 数据库操作
type withdrawalDB struct {
	session *dbr.Session
	ctx     *config.Context
}

func newWithdrawalDB(ctx *config.Context) *withdrawalDB {
	return &withdrawalDB{
		session: ctx.DB(),
		ctx:     ctx,
	}
}

// LoadAll 加载全部6000条数据到内存
func (d *withdrawalDB) LoadAll() ([]*simRecord, error) {
	var results []*struct {
		SimDate     time.Time `db:"sim_date"`
		RecordIndex int       `db:"record_index"`
		Name        string    `db:"name"`
		Gender      string    `db:"gender"`
		BankName    string    `db:"bank_name"`
		CardTail    string    `db:"card_tail"`
		AmountText  string    `db:"amount_text"`
		AmountValue int64     `db:"amount_value"`
		SimTime     time.Time `db:"sim_timestamp"`
	}

	_, err := d.session.Select(
		"sim_date, record_index, name, gender, bank_name, card_tail, amount_text, amount_value, sim_timestamp",
	).From("withdrawal_simulation").
		OrderAsc("sim_date").
		OrderAsc("record_index").
		Load(&results)

	if err != nil {
		return nil, err
	}

	records := make([]*simRecord, 0, len(results))
	for _, r := range results {
		records = append(records, &simRecord{
			SimDate:     r.SimDate.Format("2006-01-02"),
			SimTime:     r.SimTime,
			RecordIndex: r.RecordIndex,
			Name:        r.Name,
			Gender:      r.Gender,
			BankName:    r.BankName,
			CardTail:    r.CardTail,
			AmountText:  r.AmountText,
			AmountValue: r.AmountValue,
		})
	}
	return records, nil
}

// LoadAllContext 加载全部6000条数据（带超时控制）
func (d *withdrawalDB) LoadAllContext(ctx context.Context) ([]*simRecord, error) {
	var results []*struct {
		SimDate     time.Time `db:"sim_date"`
		RecordIndex int       `db:"record_index"`
		Name        string    `db:"name"`
		Gender      string    `db:"gender"`
		BankName    string    `db:"bank_name"`
		CardTail    string    `db:"card_tail"`
		AmountText  string    `db:"amount_text"`
		AmountValue int64     `db:"amount_value"`
		SimTime     time.Time `db:"sim_timestamp"`
	}

	_, err := d.session.Select(
		"sim_date, record_index, name, gender, bank_name, card_tail, amount_text, amount_value, sim_timestamp",
	).From("withdrawal_simulation").
		OrderAsc("sim_date").
		OrderAsc("record_index").
		LoadContext(ctx, &results)

	if err != nil {
		return nil, err
	}

	records := make([]*simRecord, 0, len(results))
	for _, r := range results {
		records = append(records, &simRecord{
			SimDate:     r.SimDate.Format("2006-01-02"),
			SimTime:     r.SimTime,
			RecordIndex: r.RecordIndex,
			Name:        r.Name,
			Gender:      r.Gender,
			BankName:    r.BankName,
			CardTail:    r.CardTail,
			AmountText:  r.AmountText,
			AmountValue: r.AmountValue,
		})
	}
	return records, nil
}

// LoadByDate 按日期加载记录
func (d *withdrawalDB) LoadByDate(simDate string) ([]*simRecord, error) {
	var results []*struct {
		SimDate     time.Time `db:"sim_date"`
		RecordIndex int       `db:"record_index"`
		Name        string    `db:"name"`
		Gender      string    `db:"gender"`
		BankName    string    `db:"bank_name"`
		CardTail    string    `db:"card_tail"`
		AmountText  string    `db:"amount_text"`
		AmountValue int64     `db:"amount_value"`
		SimTime     time.Time `db:"sim_timestamp"`
	}

	_, err := d.session.Select(
		"sim_date, record_index, name, gender, bank_name, card_tail, amount_text, amount_value, sim_timestamp",
	).From("withdrawal_simulation").
		Where("sim_date = ?", simDate).
		OrderAsc("record_index").
		Load(&results)

	if err != nil {
		return nil, err
	}

	records := make([]*simRecord, 0, len(results))
	for _, r := range results {
		records = append(records, &simRecord{
			SimDate:     r.SimDate.Format("2006-01-02"),
			SimTime:     r.SimTime,
			RecordIndex: r.RecordIndex,
			Name:        r.Name,
			Gender:      r.Gender,
			BankName:    r.BankName,
			CardTail:    r.CardTail,
			AmountText:  r.AmountText,
			AmountValue: r.AmountValue,
		})
	}
	return records, nil
}

// Count 返回总记录数
func (d *withdrawalDB) Count() (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("withdrawal_simulation").Load(&count)
	return count, err
}

// CountByDate 返回某天的记录数
func (d *withdrawalDB) CountByDate(simDate string) (int64, error) {
	var count int64
	_, err := d.session.Select("count(*)").From("withdrawal_simulation").Where("sim_date = ?", simDate).Load(&count)
	return count, err
}
