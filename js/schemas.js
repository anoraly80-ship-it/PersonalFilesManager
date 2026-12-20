// ===== بداية الملف =====
const SCHEMAS = {
  personal: {
    id: 'personal',
    title: 'السجل الشامل',
    icon: '📁',
    fields: [
      { key: 'fullName', label: 'الاسم الكامل', type: 'text', required: true, placeholder: 'الاسم الرباعي', box: 'المعلومات الشخصية والأصل' },
      { key: 'nicknames', label: 'الكنية', type: 'list', itemType: 'text', placeholder: 'الكنية', addLabel: 'إضافة كنية', box: 'المعلومات الشخصية والأصل' },
      { key: 'tribalOrigin', label: 'الأصل القبلي', type: 'text', box: 'المعلومات الشخصية والأصل' },
      { key: 'previousPartyOrientation', label: 'التوجه الحزبي السابق', type: 'text', box: 'المعلومات الشخصية والأصل' },
      { key: 'currentPartyOrientation', label: 'التوجه الحزبي الحالي', type: 'text', box: 'المعلومات الشخصية والأصل' },

      { key: 'birthDate', label: 'تاريخ الميلاد', type: 'date', required: true, box: 'الميلاد ومكان الميلاد' },
      { key: 'birthGovernorate', label: 'المحافظة / المدينة', type: 'text', half: true, hideLabel: true, gridLabel: 'مكان الميلاد', placeholder: 'المحافظة / المدينة', box: 'الميلاد ومكان الميلاد' },
      { key: 'birthDirectorate', label: 'المديرية', type: 'text', half: true, hideLabel: true, placeholder: 'المديرية', box: 'الميلاد ومكان الميلاد' },
      { key: 'birthSubdistrict', label: 'العزلة', type: 'text', half: true, hideLabel: true, placeholder: 'العزلة', box: 'الميلاد ومكان الميلاد' },
      { key: 'birthVillage', label: 'القرية', type: 'text', half: true, hideLabel: true, placeholder: 'القرية', box: 'الميلاد ومكان الميلاد' },

      { key: 'gender', label: 'الجنس', type: 'select', options: ['ذكر', 'أنثى'], box: 'الجنسية والتواصل' },
      { key: 'nationalities', label: 'الجنسية', type: 'list', itemType: 'text', placeholder: 'الجنسية', addLabel: 'إضافة جنسية', box: 'الجنسية والتواصل' },
      { key: 'nationalIds', label: 'الرقم الوطني', type: 'list', itemType: 'text', placeholder: 'الرقم الوطني', addLabel: 'إضافة رقم وطني', sensitive: true, box: 'الجنسية والتواصل' },
      { key: 'phones', label: 'رقم الهاتف', type: 'list', itemType: 'tel', placeholder: 'رقم الهاتف', addLabel: 'إضافة هاتف', box: 'الجنسية والتواصل' },
      { key: 'emails', label: 'البريد الإلكتروني', type: 'list', itemType: 'email', placeholder: 'البريد الإلكتروني', addLabel: 'إضافة بريد', box: 'الجنسية والتواصل' },

      { key: 'currentResidenceName', label: 'مكان الإقامة الحالية', type: 'text', box: 'الإقامة' },
      { key: 'currentResidenceCoords', label: 'إحداثية مكان الإقامة الحالية', type: 'coords', box: 'الإقامة' },
      { key: 'originResidenceName', label: 'مكان الإقامة الأصلية', type: 'text', box: 'الإقامة' },
      { key: 'originResidenceCoords', label: 'إحداثية مكان الإقامة الأصلية', type: 'coords', box: 'الإقامة' },

      {
        key: 'visitedWorkplaces', label: 'أماكن العمل التي تزورها', type: 'group',
        box: 'أماكن العمل التي تزورها',
        addLabel: 'إضافة مكان عمل',
        template: [
          { key: 'info', label: 'المعلومات', type: 'textarea' },
          { key: 'coords', label: 'الإحداثية', type: 'coords' }
        ]
      },

      {
        key: 'qualifications', label: 'المؤهلات الدراسية', type: 'group',
        box: 'المؤهلات الدراسية',
        addLabel: 'إضافة مؤهل دراسي',
        template: [
          { key: 'institution', label: 'الجهة التعليمية', type: 'text', half: true },
          { key: 'specialization', label: 'التخصص', type: 'text', half: true },
          { key: 'graduationYear', label: 'سنة التخرج', type: 'text', half: true },
          { key: 'level', label: 'تقييم المستوى', type: 'text', half: true }
        ]
      },

      {
        key: 'travels', label: 'الدول التي سافرت إليها', type: 'group',
        box: 'الدول التي سافرت إليها',
        addLabel: 'إضافة دولة',
        template: [
          { key: 'country', label: 'الدولة', type: 'text' },
          { key: 'visitDate', label: 'تاريخ السفر', type: 'date', half: true },
          { key: 'returnDate', label: 'تاريخ العودة', type: 'date', half: true },
          { key: 'reason', label: 'سبب السفر', type: 'text' }
        ]
      },

      {
        key: 'jobs', label: 'جهات العمل', type: 'group',
        box: 'جهات العمل',
        addLabel: 'إضافة جهة عمل',
        template: [
          { key: 'company', label: 'جهة العمل', type: 'text', half: true },
          { key: 'position', label: 'المسمى الوظيفي', type: 'text', half: true }
        ]
      },

      { key: 'orgJoinDate', label: 'تاريخ الانضمام إلى جهة العمل/المؤسسة', type: 'date', half: true, box: 'العمل والمهام مع الجهة/المؤسسة' },
      { key: 'orgLeaveDate', label: 'تاريخ الانفصال عن الجهة', type: 'date', half: true, box: 'العمل والمهام مع الجهة/المؤسسة' },
      { key: 'orgLeaveReason', label: 'سبب الانفصال', type: 'textarea', box: 'العمل والمهام مع الجهة/المؤسسة' },
      { key: 'currentRoles', label: 'العمل الحالي', type: 'list', itemType: 'textarea', placeholder: 'العمل الحالي', addLabel: 'إضافة عمل حالي', box: 'العمل والمهام مع الجهة/المؤسسة' },
      { key: 'orgTasks', label: 'الأعمال والمهام مع الجهة', type: 'list', itemType: 'textarea', placeholder: 'المهمة', addLabel: 'إضافة مهمة', box: 'العمل والمهام مع الجهة/المؤسسة' },
      { key: 'achievements', label: 'أبرز الإنجازات', type: 'list', itemType: 'textarea', placeholder: 'الإنجاز', addLabel: 'إضافة إنجاز', box: 'العمل والمهام مع الجهة/المؤسسة' },

      { key: 'maritalStatus', label: 'الحالة الاجتماعية', type: 'select', options: ['أعزب', 'متزوج', 'مطلق', 'أرمل'], box: 'الحالة الاجتماعية والزوجات' },
      {
        key: 'wives', label: 'بيانات الزوجات', type: 'group',
        showIf: { key: 'maritalStatus', equals: 'متزوج' },
        box: 'الحالة الاجتماعية والزوجات',
        addLabel: 'إضافة زوجة',
        template: [
          { key: 'name', label: 'اسم الزوجة', type: 'text', half: true },
          { key: 'work', label: 'أعمالها خارج المنزل', type: 'text', half: true }
        ]
      },

      {
        key: 'children', label: 'الأولاد', type: 'group',
        box: 'الأولاد',
        addLabel: 'إضافة ولد',
        template: [
          { key: 'name', label: 'الاسم', type: 'text' },
          { key: 'age', label: 'العمر', type: 'text', half: true },
          { key: 'work', label: 'العمل', type: 'text', half: true }
        ]
      },

      {
        key: 'firstRelatives', label: 'الأقارب من الدرجة الأولى', type: 'group',
        box: 'الأقارب من الدرجة الأولى',
        addLabel: 'إضافة قريب',
        template: [
          { key: 'name', label: 'اسم القريب', type: 'text' },
          { key: 'relation', label: 'صلة القرابة', type: 'text', half: true },
          { key: 'work', label: 'العمل الذي يقوم به', type: 'text', half: true }
        ]
      },

      {
        key: 'secondRelatives', label: 'المقربون من الدرجة الثانية', type: 'group',
        box: 'المقربون من الدرجة الثانية',
        addLabel: 'إضافة قريب',
        template: [
          { key: 'name', label: 'اسم القريب', type: 'text' },
          { key: 'relation', label: 'صلة القرابة', type: 'text', half: true },
          { key: 'work', label: 'العمل الذي يقوم به', type: 'text', half: true }
        ]
      },

      {
        key: 'acquaintances', label: 'المعارف', type: 'group',
        box: 'المعارف',
        addLabel: 'إضافة معروف',
        template: [
          { key: 'name', label: 'اسم المعروف', type: 'text', half: true },
          { key: 'work', label: 'عمله', type: 'text', half: true }
        ]
      },

      { key: 'notes', label: 'أبرز البيانات والملاحظات', type: 'textarea', box: 'الملاحظات والتقرير التلقائي' },
      { key: 'autoReport', label: 'التقرير التلقائي', type: 'report', box: 'الملاحظات والتقرير التلقائي' }
    ]
  }
};
