declare module "qz-tray" {
  interface QzWebsocket {
    isActive(): boolean;
    connect(): Promise<void>;
  }

  interface QzPrinters {
    getDefault(): Promise<string>;
    find(query: string): Promise<string | string[]>;
  }

  interface QzConfigOptions {
    size?: {
      width?: number;
      height?: number;
      custom?: boolean;
    };
    units?: "in" | "cm" | "mm";
    margins?:
      | number
      | {
          top?: number;
          right?: number;
          bottom?: number;
          left?: number;
        };
    colorType?: "color" | "grayscale" | "blackwhite" | "default";
    scaleContent?: boolean;
    jobName?: string;
  }

  interface QzConfig {
    readonly printer: unknown;
  }

  interface QzConfigs {
    create(printer: string, options?: QzConfigOptions): QzConfig;
  }

  interface QzSecurity {
    setCertificatePromise(handler: () => Promise<string>): void;
    setSignaturePromise(factory: (toSign: string) => Promise<string>): void;
    setSignatureAlgorithm(algorithm: "SHA1" | "SHA256" | "SHA512"): void;
  }

  interface QzDatoHtmlPixel {
    type: "pixel";
    format: "html";
    flavor: "plain";
    data: string;
  }

  interface QzTray {
    websocket: QzWebsocket;
    security: QzSecurity;
    printers: QzPrinters;
    configs: QzConfigs;
    print(config: QzConfig, data: QzDatoHtmlPixel[]): Promise<void>;
  }

  const qz: QzTray;
  export = qz;
}
