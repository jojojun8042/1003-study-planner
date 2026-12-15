// 약관 문서는 public 폴더의 terms.html, privacy.html, licenses.html이다
const LINKS = [['/terms', '이용약관'], ['/privacy', '개인정보처리방침'], ['/licenses', '라이선스'], ['mailto:jojojun8042@gmail.com', '문의하기']];

export default function LegalLinks() {
  return LINKS.map(([href, label], i) => (
    <span key={href}>{i > 0 && ' · '}<a href={href} target={href[0] === '/' ? '_blank' : undefined} rel="noreferrer">{label}</a></span>
  ));
}
