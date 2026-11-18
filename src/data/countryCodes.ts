export interface CountryDialCode {
  iso: string;
  dial: string;
  nameAr: string;
  nameEn: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCode[] = [
  // Arab countries prioritized first
  { iso: 'YE', dial: '+967', nameAr: 'اليمن', nameEn: 'Yemen' },
  { iso: 'SA', dial: '+966', nameAr: 'السعودية', nameEn: 'Saudi Arabia' },
  { iso: 'AE', dial: '+971', nameAr: 'الإمارات', nameEn: 'United Arab Emirates' },
  { iso: 'OM', dial: '+968', nameAr: 'عُمان', nameEn: 'Oman' },
  { iso: 'EG', dial: '+20', nameAr: 'مصر', nameEn: 'Egypt' },
  { iso: 'KW', dial: '+965', nameAr: 'الكويت', nameEn: 'Kuwait' },
  { iso: 'QA', dial: '+974', nameAr: 'قطر', nameEn: 'Qatar' },
  { iso: 'BH', dial: '+973', nameAr: 'البحرين', nameEn: 'Bahrain' },
  { iso: 'JO', dial: '+962', nameAr: 'الأردن', nameEn: 'Jordan' },
  { iso: 'IQ', dial: '+964', nameAr: 'العراق', nameEn: 'Iraq' },
  { iso: 'PS', dial: '+970', nameAr: 'فلسطين', nameEn: 'Palestine' },
  { iso: 'LB', dial: '+961', nameAr: 'لبنان', nameEn: 'Lebanon' },
  { iso: 'SY', dial: '+963', nameAr: 'سوريا', nameEn: 'Syria' },
  { iso: 'SD', dial: '+249', nameAr: 'السودان', nameEn: 'Sudan' },
  { iso: 'MA', dial: '+212', nameAr: 'المغرب', nameEn: 'Morocco' },
  { iso: 'DZ', dial: '+213', nameAr: 'الجزائر', nameEn: 'Algeria' },
  { iso: 'TN', dial: '+216', nameAr: 'تونس', nameEn: 'Tunisia' },
  { iso: 'LY', dial: '+218', nameAr: 'ليبيا', nameEn: 'Libya' },
  { iso: 'MR', dial: '+222', nameAr: 'موريتانيا', nameEn: 'Mauritania' },
  { iso: 'SO', dial: '+252', nameAr: 'الصومال', nameEn: 'Somalia' },
  { iso: 'DJ', dial: '+253', nameAr: 'جيبوتي', nameEn: 'Djibouti' },
  { iso: 'KM', dial: '+269', nameAr: 'جزر القمر', nameEn: 'Comoros' },
  // Global countries
  { iso: 'US', dial: '+1', nameAr: 'الولايات المتحدة', nameEn: 'United States' },
  { iso: 'CA', dial: '+1', nameAr: 'كندا', nameEn: 'Canada' },
  { iso: 'GB', dial: '+44', nameAr: 'المملكة المتحدة', nameEn: 'United Kingdom' },
  { iso: 'TR', dial: '+90', nameAr: 'تركيا', nameEn: 'Turkey' },
  { iso: 'DE', dial: '+49', nameAr: 'ألمانيا', nameEn: 'Germany' },
  { iso: 'FR', dial: '+33', nameAr: 'فرنسا', nameEn: 'France' },
  { iso: 'IT', dial: '+39', nameAr: 'إيطاليا', nameEn: 'Italy' },
  { iso: 'ES', dial: '+34', nameAr: 'إسبانيا', nameEn: 'Spain' },
  { iso: 'NL', dial: '+31', nameAr: 'هولندا', nameEn: 'Netherlands' },
  { iso: 'SE', dial: '+46', nameAr: 'السويد', nameEn: 'Sweden' },
  { iso: 'CH', dial: '+41', nameAr: 'سويسرا', nameEn: 'Switzerland' },
  { iso: 'RU', dial: '+7', nameAr: 'روسيا', nameEn: 'Russia' },
  { iso: 'CN', dial: '+86', nameAr: 'الصين', nameEn: 'China' },
  { iso: 'IN', dial: '+91', nameAr: 'الهند', nameEn: 'India' },
  { iso: 'PK', dial: '+92', nameAr: 'باكستان', nameEn: 'Pakistan' },
  { iso: 'ID', dial: '+62', nameAr: 'إندونيسيا', nameEn: 'Indonesia' },
  { iso: 'MY', dial: '+60', nameAr: 'ماليزيا', nameEn: 'Malaysia' },
  { iso: 'JP', dial: '+81', nameAr: 'اليابان', nameEn: 'Japan' },
  { iso: 'KR', dial: '+82', nameAr: 'كوريا الجنوبية', nameEn: 'South Korea' },
  { iso: 'AU', dial: '+61', nameAr: 'أستراليا', nameEn: 'Australia' },
  { iso: 'BR', dial: '+55', nameAr: 'البرازيل', nameEn: 'Brazil' },
  { iso: 'ZA', dial: '+27', nameAr: 'جنوب أفريقيا', nameEn: 'South Africa' },
  { iso: 'NG', dial: '+234', nameAr: 'نيجيريا', nameEn: 'Nigeria' },
  { iso: 'KE', dial: '+254', nameAr: 'كينيا', nameEn: 'Kenya' },
  { iso: 'ET', dial: '+251', nameAr: 'إثيوبيا', nameEn: 'Ethiopia' },
];
