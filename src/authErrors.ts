export function explainAuth(error:unknown):string {
 const e=(error&&typeof error==='object'?error:{}) as {code?:unknown;message?:unknown;status?:unknown;name?:unknown};
 const code=typeof e.code==='string'?e.code:'';
 const status=typeof e.status==='number'&&Number.isInteger(e.status)&&e.status>=100&&e.status<=599?e.status:0;
 const message=typeof e.message==='string'?e.message:'';
 const suffix=[status?'HTTP '+status:'',/^[a-zA-Z0-9_]{1,60}$/.test(code)?code:''].filter(Boolean).join(' · ');
 const known:Record<string,string>={
 invalid_credentials:'Неверная почта или пароль.',
 email_not_confirmed:'Подтвердите электронную почту. Можно запросить новый код.',
 otp_expired:'Код истёк или неверен. Запросите новый.',
 over_email_send_rate_limit:'Превышен лимит отправки писем. Повторите попытку позже.',
 over_request_rate_limit:'Слишком много запросов. Повторите попытку позже.',
 weak_password:'Выберите более надёжный пароль.',
 user_already_exists:'Аккаунт уже существует. Попробуйте войти или восстановить пароль.',
 email_exists:'Аккаунт уже существует. Попробуйте войти.',
 email_address_invalid:'Укажите действующий адрес электронной почты.',
 email_address_not_authorized:'Почтовый сервис не разрешает отправку на этот адрес. Проверьте Custom SMTP.',
 email_provider_disabled:'Регистрация по почте отключена на сервере.',
 signup_disabled:'Регистрация новых пользователей отключена на сервере.',
 captcha_failed:'Сервер требует CAPTCHA. Необходима настройка приложения.',
 validation_failed:'Сервер отклонил введённые данные.',
 user_banned:'Доступ к аккаунту ограничен.',
 '23505':'Это имя пользователя уже занято.',
 '42501':'Сервер отклонил операцию из-за прав доступа.',
 '42P01':'Не установлена необходимая миграция базы данных.'
 };
 let detail='';
 if(code==='P0001'&&message==='Имя и @адрес можно менять раз в 7 дней')detail=message;
 else if(known[code])detail=known[code];
 else if(/error sending (confirmation|recovery|verification|magic link|email)|smtp|gomail|mailer/i.test(message))detail='Сервер не смог отправить письмо. Проверьте SMTP и Auth Logs в Supabase.';
 else if(/database error|error saving new user/i.test(message))detail='Сервер не смог сохранить аккаунт. Проверьте Auth Logs и Postgres Logs.';
 else if(status===401||status===403)detail='Сервер отклонил доступ. Проверьте адрес проекта и публичный API-ключ.';
 else if(status===429)detail='Превышен лимит запросов. Повторите попытку позже.';
 else if(status>=500||code==='unexpected_failure')detail='Ошибка сервера авторизации. Проверьте Auth Logs в Supabase, включая SMTP и базу данных.';
 else if(e.name==='AuthRetryableFetchError'||e.name==='AbortError'||/network request failed|failed to fetch|fetch failed|network error|timed? out/i.test(message))detail='Не удалось связаться с сервером. Проверьте подключение, доступность Supabase и попробуйте другую сеть.';
 else detail='Не удалось выполнить запрос. Проверьте настройки сервера и попробуйте снова.';
 return detail+(suffix?' ('+suffix+')':'');
}
