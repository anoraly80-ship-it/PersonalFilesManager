const SCHEMAS = {
  personal: {
    id: 'personal',
    title: 'السجل الشامل',
    icon: '📁',
    fields: [
      { key: 'fullName', label: 'الاسم الكامل', type: 'text', required: true, placeholder: 'الاسم الرباعي' },
      { key: 'nicknames', label: 'الكنية', type: 'list', itemType: 'text', placeholder: 'الكنية', addLabel: '➕ إضافة كنية أخرى' },
      { key: 'tribalOrigin', label: 'الأصل القبلي', type: 'text' },
      { key: 'birthDate', label: 'تاريخ الميلاد', type: 'date', required: true },
      { key: 'birthGovernorate', label: 'مكان الميلاد - المحافظة', type: 'text' },
      { key: 'birthDirectorate', label: 'مكان الميلاد - المديرية', type: 'text' },
      { key: 'birthSubdistrict', label: 'مكان الميلاد - العزلة', type: 'text' },
      { key: 'birthVillage', label: 'مكان الميلاد - القرية', type: 'text' },
      { key: 'gender', label: 'الجنس', type: 'select', options: ['ذكر', 'أنثى'] },
      { key: 'nationalities', label: 'الجنسية', type: 'list', itemType: 'text', placeholder: 'الجنسية', addLabel: '➕ إضافة جنسية أخرى' },
      { key: 'nationalIds', label: 'الرقم الوطني', type: 'list', itemType: 'text', placeholder: 'الرقم الوطني', addLabel: '➕ إضافة رقم وطني آخر', sensitive: true },
      { key: 'phones', label: 'رقم الهاتف', type: 'list', itemType: 'tel', placeholder: 'رقم الهاتف', addLabel: '➕ إضافة رقم هاتف آخر' },
      { key: 'emails', label: 'البريد الإلكتروني', type: 'list', itemType: 'email', placeholder: 'البريد الإلكتروني', addLabel: '➕ إضافة بريد إلكتروني آخر' },
      { key: 'currentResidenceName', label: 'اسم الإقامة الحالية', type: 'text' },
      { key: 'currentResidenceCoords', label: 'إحداثية الإقامة الحالية', type: 'coords' },
      { key: 'originResidenceName', label: 'اسم الإقامة الأصلية', type: 'text' },
      { key: 'originResidenceCoords', label: 'إحداثية الإقامة الأصلية', type: 'coords' },
      {
        key: 'visitedWorkplaces', label: 'أماكن العمل التي تزورها', type: 'group',
        addLabel: '➕ إضافة مكان عمل آخر',
        template: [
          { key: 'info', label: 'معلومات', type: 'textarea' },
          { key: 'coords', label: 'الإحداثية', type: 'coords' }
        ]
      },
      {
        key: 'qualifications', label: 'المؤهلات الدراسية', type: 'group',
        addLabel: '➕ إضافة مؤهل دراسي آخر',
        template: [
          { key: 'institution', label: 'الجهة التعليمية', type: 'text' },
          { key: 'specialization', label: 'التخصص', type: 'text' },
          { key: 'graduationYear', label: 'سنة التخرج', type: 'text' },
          { key: 'level', label: 'تقييم المستوى', type: 'text' }
        ]
      },
      {
        key: 'travels', label: 'الدول التي سافرت إليها', type: 'group',
        addLabel: '➕ إضافة دولة أخرى',
        template: [
          { key: 'country', label: 'الدولة', type: 'text' },
          { key: 'visitDate', label: 'تاريخ السفر', type: 'date' },
          { key: 'returnDate', label: 'تاريخ العودة', type: 'date' },
          { key: 'reason', label: 'سبب السفر', type: 'text' }
        ]
      },
      {
        key: 'jobs', label: 'جهات العمل', type: 'group',
        addLabel: '➕ إضافة جهة عمل أخرى',
        template: [
          { key: 'company', label: 'جهة العمل', type: 'text' },
          { key: 'position', label: 'المسمى الوظيفي', type: 'text' }
        ]
      },
      { key: 'orgJoinDate', label: 'تاريخ الانضمام إلى جهة العمل/المؤسسة', type: 'date' },
      { key: 'orgLeaveDate', label: 'تاريخ الانفصال عن جهة العمل/المؤسسة', type: 'date' },
      { key: 'orgLeaveReason', label: 'سبب الانفصال', type: 'textarea' },
      { key: 'currentRoles', label: 'العمل الحالي (اختياري)', type: 'list', itemType: 'textarea', placeholder: 'العمل الحالي', addLabel: '➕ إضافة عمل حالي آخر' },
      { key: 'orgTasks', label: 'الأعمال والمهام مع جهة العمل/المؤسسة', type: 'list', itemType: 'textarea', placeholder: 'المهمة', addLabel: '➕ إضافة مهمة أخرى' },
      { key: 'achievements', label: 'أبرز الإنجازات', type: 'list', itemType: 'textarea', placeholder: 'الإنجاز', addLabel: '➕ إضافة إنجاز آخر' },
      { key: 'maritalStatus', label: 'الحالة الاجتماعية (اختياري)', type: 'select', options: ['أعزب', 'متزوج', 'مطلق', 'أرمل'] },
      {
        key: 'wives', label: 'بيانات الزوجات', type: 'group',
        showIf: { key: 'maritalStatus', equals: 'متزوج' },
        addLabel: '➕ إضافة زوجة أخرى',
        template: [
          { key: 'name', label: 'اسم الزوجة', type: 'text' },
          { key: 'work', label: 'أعمالها خارج المنزل', type: 'text' }
        ]
      },
      {
        key: 'children', label: 'الأولاد', type: 'group',
        addLabel: '➕ إضافة ولد آخر',
        template: [
          { key: 'name', label: 'الاسم', type: 'text' },
          { key: 'age', label: 'العمر', type: 'text' },
          { key: 'work', label: 'العمل', type: 'text' }
        ]
      },
      {
        key: 'firstRelatives', label: 'الأقارب من الدرجة الأولى', type: 'group',
        addLabel: '➕ إضافة قريب آخر',
        template: [
          { key: 'name', label: 'اسم القريب', type: 'text' },
          { key: 'relation', label: 'صلة القرابة', type: 'text' },
          { key: 'work', label: 'العمل الذي يقوم به', type: 'text' }
        ]
      },
      {
        key: 'acquaintances', label: 'المعارف', type: 'group',
        addLabel: '➕ إضافة معروف آخر',
        template: [
          { key: 'name', label: 'اسم المعروف', type: 'text' },
          { key: 'work', label: 'عمله', type: 'text' }
        ]
      },
      { key: 'notes', label: 'أبرز البيانات والملاحظات', type: 'textarea' },
      { key: 'autoReport', label: 'التقرير التلقائي', type: 'report' }
    ]
  }
};
