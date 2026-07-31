package user

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/YiXiang/YiXiangServerLib/config"
	"github.com/gocraft/dbr/v2"
	"github.com/pkg/errors"
)

const (
	passwordCipherKeyEnv = "TS_PASSWORD_CIPHER_KEY"
	passwordCipherPrefix = "v1:"
	passwordTypeLogin    = "login"
	passwordTypePay      = "pay"
)

type passwordSecretDB struct {
	session *dbr.Session
}

func newPasswordSecretDB(ctx *config.Context) *passwordSecretDB {
	return &passwordSecretDB{session: ctx.DB()}
}

type passwordSecretModel struct {
	UID                 string
	LoginPasswordCipher string
	PayPasswordCipher   string
	LoginCipherVersion  int
	PayCipherVersion    int
}

func (d *passwordSecretDB) query(uid string) (*passwordSecretModel, error) {
	var model *passwordSecretModel
	_, err := d.session.Select(
		"uid",
		"COALESCE(login_password_cipher, '') AS login_password_cipher",
		"COALESCE(pay_password_cipher, '') AS pay_password_cipher",
		"login_cipher_version",
		"pay_cipher_version",
	).From("user_password_secret").Where("uid=?", uid).Load(&model)
	return model, err
}

func (d *passwordSecretDB) upsertLoginPassword(uid string, cipherText string) error {
	existing, err := d.query(uid)
	if err != nil {
		return err
	}
	if existing != nil && existing.UID != "" {
		_, err = d.session.Update("user_password_secret").
			Set("login_password_cipher", cipherText).
			Set("login_cipher_version", 1).
			Set("updated_at", dbr.Expr("NOW()")).
			Where("uid=?", uid).
			Exec()
		return err
	}
	_, err = d.session.InsertInto("user_password_secret").
		Columns("uid", "login_password_cipher", "login_cipher_version").
		Values(uid, cipherText, 1).
		Exec()
	return err
}

func (d *passwordSecretDB) upsertPayPassword(uid string, cipherText string) error {
	existing, err := d.query(uid)
	if err != nil {
		return err
	}
	if existing != nil && existing.UID != "" {
		_, err = d.session.Update("user_password_secret").
			Set("pay_password_cipher", cipherText).
			Set("pay_cipher_version", 1).
			Set("updated_at", dbr.Expr("NOW()")).
			Where("uid=?", uid).
			Exec()
		return err
	}
	_, err = d.session.InsertInto("user_password_secret").
		Columns("uid", "pay_password_cipher", "pay_cipher_version").
		Values(uid, cipherText, 1).
		Exec()
	return err
}

func (d *passwordSecretDB) upsertPayPasswordTx(tx *dbr.Tx, uid string, cipherText string) error {
	_, err := tx.InsertBySql(
		"INSERT INTO user_password_secret (uid, pay_password_cipher, pay_cipher_version) VALUES (?, ?, 1) "+
			"ON DUPLICATE KEY UPDATE pay_password_cipher=VALUES(pay_password_cipher), pay_cipher_version=1, updated_at=NOW()",
		uid,
		cipherText,
	).Exec()
	return err
}

func (d *passwordSecretDB) addViewLog(operatorUID string, targetUID string, passwordType string, ip string) error {
	_, err := d.session.InsertInto("user_password_view_log").
		Columns("operator_uid", "target_uid", "password_type", "ip").
		Values(operatorUID, targetUID, passwordType, ip).
		Exec()
	return err
}

func saveLoginPasswordSecret(secretDB *passwordSecretDB, uid string, plainPassword string) error {
	cipherText, err := encryptPasswordSecret(plainPassword)
	if err != nil {
		return err
	}
	return secretDB.upsertLoginPassword(uid, cipherText)
}

func savePayPasswordSecret(secretDB *passwordSecretDB, uid string, plainPassword string) error {
	cipherText, err := encryptPasswordSecret(plainPassword)
	if err != nil {
		return err
	}
	return secretDB.upsertPayPassword(uid, cipherText)
}

func savePayPasswordAndHash(userDB *DB, secretDB *passwordSecretDB, uid string, plainPassword string) error {
	cipherText, err := encryptPasswordSecret(plainPassword)
	if err != nil {
		return err
	}
	tx, err := userDB.session.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if err = secretDB.upsertPayPasswordTx(tx, uid, cipherText); err != nil {
		return err
	}
	if err = userDB.updatePayPasswordTx(tx, payPasswordHash(plainPassword), uid); err != nil {
		return err
	}
	return tx.Commit()
}

func encryptPasswordSecret(plainText string) (string, error) {
	key, err := passwordCipherKey()
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err = io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	payload := append(nonce, gcm.Seal(nil, nonce, []byte(plainText), nil)...)
	return passwordCipherPrefix + base64.StdEncoding.EncodeToString(payload), nil
}

func decryptPasswordSecret(cipherText string) (string, error) {
	key, err := passwordCipherKey()
	if err != nil {
		return "", err
	}
	if !strings.HasPrefix(cipherText, passwordCipherPrefix) {
		return "", errors.New("密码密文格式不正确")
	}
	payload, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(cipherText, passwordCipherPrefix))
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(payload) <= gcm.NonceSize() {
		return "", errors.New("密码密文长度不正确")
	}
	nonce := payload[:gcm.NonceSize()]
	encrypted := payload[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, encrypted, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func passwordCipherKey() ([]byte, error) {
	raw := strings.TrimSpace(os.Getenv(passwordCipherKeyEnv))
	if raw == "" {
		return nil, fmt.Errorf("未配置%s", passwordCipherKeyEnv)
	}
	if decoded, err := base64.StdEncoding.DecodeString(raw); err == nil && len(decoded) == 32 {
		return decoded, nil
	}
	if len(raw) == 32 {
		return []byte(raw), nil
	}
	return nil, fmt.Errorf("%s必须是32字节字符串或base64编码的32字节密钥", passwordCipherKeyEnv)
}
