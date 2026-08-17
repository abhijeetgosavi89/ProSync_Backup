"use client";
import { useState, useEffect, useRef } from "react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  Avatar,
  Progress,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Input,
  Textarea,
} from "@heroui/react";
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Users,
  Building,
  Code,
  Compass,
  Wrench,
  Globe,
  Phone,
  Mail,
  MapPin,
  Award,
  Target,
  Zap,
  ArrowRight,
  PlayCircle,
  CheckCircle,
  TrendingUp,
  Shield,
  Clock,
  Lightbulb,
  Menu,
  X,
  Send,
  Download,
  Eye,
  MousePointer,
  Layers,
} from "lucide-react";
import { Facebook, Twitter, Linkedin, Instagram } from "lucide-react";
import { useRouter } from "next/navigation";

const socialIcons = {
  facebook: Facebook,
  twitter: Twitter,
  linkedin: Linkedin,
  instagram: Instagram,
};

const HERO_SLIDES = [
  {
    id: 1,
    title: "WE HELP CREATE",
    subtitle: "Engineering Excellence",
    description:
      "We enhance your engineering capabilities. Clients leverage our skilled engineering resources to reduce product development cost and accelerate the development cycle.",
    image: "bg-gradient-to-br from-blue-600 via-purple-600 to-indigo-800",
    cta: "Get Started",
    features: ["Cost Reduction", "Faster Development", "Expert Resources"],
    particles: true,
  },
  {
    id: 2,
    title: "INNOVATIVE SOLUTIONS",
    subtitle: "Cutting-Edge Technology",
    description:
      "From CAD design to IT services, we provide comprehensive solutions that drive your business forward with precision and innovation.",
    image: "bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-800",
    cta: "Explore Services",
    features: ["CAD Design", "BIM Services", "IT Development"],
    particles: true,
  },
  {
    id: 3,
    title: "TRUSTED PARTNER",
    subtitle: "570+ Projects Delivered",
    description:
      "Join our growing list of satisfied clients who trust STEPRON Technologies for their engineering and IT needs.",
    image: "bg-gradient-to-br from-orange-600 via-red-600 to-pink-800",
    cta: "View Portfolio",
    features: ["40+ Team Members", "Global Clients", "24/7 Support"],
    particles: true,
  },
  {
    id: 4,
    title: "DIGITAL TRANSFORMATION",
    subtitle: "Future-Ready Solutions",
    description:
      "Transform your business with our cutting-edge digital solutions, AI-powered insights, and Industry 4.0 implementations.",
    image: "bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-800",
    cta: "Transform Now",
    features: ["AI Integration", "Cloud Solutions", "Automation"],
    particles: true,
  },
];

const SERVICES = [
  {
    icon: Building,
    title: "Architectural Design",
    description:
      "Professional Architectural CAD services with reliable and competent partnership for all your design needs.",
    color: "text-blue-600",
    bgColor: "bg-blue-50 dark:bg-blue-900/20",
    features: ["3D Modeling", "Technical Drawings", "Design Consultation"],
    image: "🏗️",
  },
  {
    icon: Layers,
    title: "Building Information Modeling",
    description:
      "3D BIM services enabling design implementation while facilitating seamless collaboration across teams.",
    color: "text-green-600",
    bgColor: "bg-green-50 dark:bg-green-900/20",
    features: ["3D BIM Models", "Clash Detection", "Project Coordination"],
    image: "🏢",
  },
  {
    icon: Compass,
    title: "Civil Engineering",
    description:
      "Functional and constructible designs meeting unique client needs while maximizing sustainability.",
    color: "text-purple-600",
    bgColor: "bg-purple-50 dark:bg-purple-900/20",
    features: ["Structural Design", "Site Planning", "Environmental Analysis"],
    image: "🌉",
  },
  {
    icon: Globe,
    title: "Land Surveying",
    description:
      "Comprehensive land surveying services for both public and private sector clients.",
    color: "text-orange-600",
    bgColor: "bg-orange-50 dark:bg-orange-900/20",
    features: ["Topographic Surveys", "Boundary Mapping", "GPS Surveys"],
    image: "🗺️",
  },
  {
    icon: Wrench,
    title: "Mechanical Engineering",
    description:
      "Vast range of mechanical engineering solutions including technical drawings and analysis.",
    color: "text-red-600",
    bgColor: "bg-red-50 dark:bg-red-900/20",
    features: ["CAD Design", "Analysis", "Prototyping"],
    image: "⚙️",
  },
  {
    icon: Code,
    title: "IT Services",
    description:
      "Web Development, Mobile app Development in React, and comprehensive IT solutions.",
    color: "text-indigo-600",
    bgColor: "bg-indigo-50 dark:bg-indigo-900/20",
    features: ["React Development", "Mobile Apps", "Cloud Solutions"],
    image: "💻",
  },
];

const TESTIMONIALS = [
  {
    name: "Greg Nikcevic",
    position: "Manager",
    company: "TechCorp Solutions",
    content:
      "It was a real great experience working with STEPRON Technologies. The guys at STEPRON did a spectacular job getting the changes in place, recommending some improvements, and aggressively working to keep to my schedule.",
    rating: 5,
    avatar: "GN",
    project: "BIM Implementation",
  },
  {
    name: "Julia Oden",
    position: "Project Manager",
    company: "BuildRight Inc.",
    content:
      "Working with STEPRON Technologies is like an extension of our company. Projects are done on time and with great attention to detail. Your engineers always finds ways to surprise me.",
    rating: 5,
    avatar: "JO",
    project: "Architectural Design",
  },
  {
    name: "Mathew Kinnear",
    position: "Design & Estimation Architect",
    company: "Engineering Plus",
    content:
      "STEPRON Technologies has provided exceptional service during our BIM 360 implementation. The staff communicates well and tackles all projects with professional integrity.",
    rating: 5,
    avatar: "MK",
    project: "Civil Engineering",
  },
  {
    name: "Sarah Chen",
    position: "CTO",
    company: "InnovateTech",
    content:
      "Their React development team delivered our mobile app ahead of schedule with exceptional quality. The attention to detail and modern architecture impressed our entire team.",
    rating: 5,
    avatar: "SC",
    project: "Mobile Development",
  },
];

const STATS = [
  {
    label: "Projects Completed",
    value: "570+",
    icon: Target,
    color: "from-blue-600 to-blue-700",
  },
  {
    label: "Team Members",
    value: "40+",
    icon: Users,
    color: "from-green-600 to-green-700",
  },
  {
    label: "Years Experience",
    value: "10+",
    icon: Award,
    color: "from-purple-600 to-purple-700",
  },
  {
    label: "Client Satisfaction",
    value: "98%",
    icon: Star,
    color: "from-orange-600 to-orange-700",
  },
];

const PROCESS_STEPS = [
  {
    step: "01",
    title: "Discovery & Planning",
    description:
      "We analyze your requirements and create a comprehensive project roadmap.",
    icon: Lightbulb,
    color: "from-blue-500 to-cyan-500",
  },
  {
    step: "02",
    title: "Design & Development",
    description:
      "Our expert team brings your vision to life with cutting-edge technology.",
    icon: Code,
    color: "from-purple-500 to-pink-500",
  },
  {
    step: "03",
    title: "Testing & Quality Assurance",
    description:
      "Rigorous testing ensures flawless performance and reliability.",
    icon: Shield,
    color: "from-green-500 to-emerald-500",
  },
  {
    step: "04",
    title: "Delivery & Support",
    description: "Seamless deployment with ongoing support and maintenance.",
    icon: CheckCircle,
    color: "from-orange-500 to-red-500",
  },
];

const PORTFOLIO_ITEMS = [
  {
    title: "Smart City Infrastructure",
    category: "Civil Engineering",
    image: "bg-gradient-to-br from-blue-400 to-blue-600",
    description:
      "Complete BIM modeling for a 50-acre smart city development project.",
    tech: ["AutoCAD", "Revit", "BIM 360"],
  },
  {
    title: "E-Commerce Platform",
    category: "IT Services",
    image: "bg-gradient-to-br from-purple-400 to-purple-600",
    description: "Full-stack e-commerce solution built with React and Node.js.",
    tech: ["React", "Node.js", "MongoDB"],
  },
  {
    title: "Industrial Complex Design",
    category: "Mechanical Engineering",
    image: "bg-gradient-to-br from-green-400 to-green-600",
    description: "Comprehensive mechanical design for manufacturing facility.",
    tech: ["SolidWorks", "AutoCAD", "ANSYS"],
  },
  {
    title: "Residential Township",
    category: "Architectural Design",
    image: "bg-gradient-to-br from-orange-400 to-orange-600",
    description:
      "Architectural planning and design for 200+ unit residential project.",
    tech: ["Revit", "3ds Max", "V-Ray"],
  },
];

export default function StepronLanding({ setPageState }) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [currentTestimonial, setCurrentTestimonial] = useState(0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [activeSection, setActiveSection] = useState("home");
  const [isVisible, setIsVisible] = useState({});
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [selectedPortfolio, setSelectedPortfolio] = useState(null);


  const observerRef = useRef();

  useEffect(() => {
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTestimonial((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Intersection Observer for animations
  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          setIsVisible((prev) => ({
            ...prev,
            [entry.target.id]: entry.isIntersecting,
          }));
        });
      },
      { threshold: 0.1 },
    );

    const elements = document.querySelectorAll("[data-animate]");
    elements.forEach((el) => observerRef.current?.observe(el));

    return () => observerRef.current?.disconnect();
  }, []);

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const prevSlide = () => {
    setCurrentSlide(
      (prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length,
    );
  };

  const goToSlide = (index) => {
    setCurrentSlide(index);
  };

  const openPortfolioModal = (item) => {
    setSelectedPortfolio(item);
    onOpen();
  };

  const Particles = () => (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {[...Array(50)].map((_, i) => (
        <div
          key={i}
          className="absolute w-1 h-1 bg-white/20 rounded-full animate-pulse"
          style={{
            left: `${Math.random() * 100}%`,
            top: `${Math.random() * 100}%`,
            animationDelay: `${Math.random() * 3}s`,
            animationDuration: `${2 + Math.random() * 2}s`,
          }}
        />
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 overflow-x-hidden">
      {/* Enhanced Navigation */}
      <nav
        className={`fixed top-0 w-full z-50 transition-all duration-300 ${scrollY > 50
            ? "bg-white/90 dark:bg-gray-900/90 backdrop-blur-lg shadow-lg"
            : "bg-transparent"
          }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-purple-600 rounded-xl flex items-center justify-center shadow-lg transform hover:scale-110 transition-transform">
                <span className="text-white font-bold text-xl">S</span>
              </div>
              <div>
                <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  STEPRON
                </span>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Technologies
                </p>
              </div>
            </div>

            <div className="hidden lg:flex space-x-8">
              {[
                "Home",
                "About",
                "Services",
                "Portfolio",
                "Process",
                "Contact",
                "Login",
              ].map((item) => (
                <a
                  key={item}
                  href={item.toLowerCase() === 'login' ? undefined : `#${item.toLowerCase()}`}
                  className={`relative text-black dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-all duration-300 font-medium cursor-pointer ${activeSection === item.toLowerCase()
                      ? "text-blue-600 dark:text-blue-400"
                      : ""
                    }`}
                  onClick={(e) => {
                    if (item.toLowerCase() === 'login') {
                      e.preventDefault(); // Prevent default anchor behavior
                      setPageState('login');
                    }
                  }}
                >
                  {item}
                  {activeSection === item.toLowerCase() && (
                    <div className="absolute -bottom-1 left-0 right-0 h-0.5 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full" />
                  )}
                </a>
              ))}
            </div>

            <div className="hidden lg:flex items-center space-x-4">
              <Button color="primary" variant="ghost" size="sm">
                <Phone className="w-4 h-4 mr-2" />
                Call Us
              </Button>
              <Button
                color="primary"
                variant="solid"
                size="sm"
                className="bg-gradient-to-r from-blue-600 to-purple-600"
              >
                Get Quote
              </Button>
            </div>

            <Button
              isIconOnly
              variant="light"
              className="lg:hidden"
              onPress={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X /> : <Menu />}
            </Button>
          </div>
        </div>

        {/* Mobile Menu */}
        {isMenuOpen && (
          <div className="lg:hidden bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700">
            <div className="px-4 py-4 space-y-4">
              {[
                "Home",
                "About",
                "Services",
                "Portfolio",
                "Process",
                "Contact",
              ].map((item) => (
                <a
                  key={item}
                  href={`#${item.toLowerCase()}`}
                  className="block text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {item}
                </a>
              ))}
              {/* Login Link */}
              <button
                className="block w-full text-left text-blue-600 dark:text-blue-400 font-semibold hover:text-blue-700 dark:hover:text-blue-300 transition-colors py-2"
                onClick={() => {
                  setIsMenuOpen(false);
                  setPageState('login');
                }}
              >
                🔐 Login
              </button>
              <div className="pt-4 border-t border-gray-200 dark:border-gray-700">
                <Button
                  color="primary"
                  fullWidth
                  className="bg-gradient-to-r from-blue-600 to-purple-600"
                >
                  Get Quote
                </Button>
              </div>
            </div>
          </div>
        )}
      </nav>

      {/* Enhanced Hero Carousel */}
      <section id="home" className="relative h-screen overflow-hidden">
        {HERO_SLIDES.map((slide, index) => (
          <div
            key={slide.id}
            className={`absolute inset-0 transition-all duration-1000 ease-in-out ${index === currentSlide
                ? "translate-x-0 opacity-100"
                : index < currentSlide
                  ? "-translate-x-full opacity-0"
                  : "translate-x-full opacity-0"
              }`}
          >
            <div
              className={`h-full ${slide.image} flex items-center justify-center relative overflow-hidden`}
            >
              {slide.particles && <Particles />}
              <div className="absolute inset-0 bg-black/40"></div>

              {/* Animated Background Elements */}
              <div className="absolute inset-0">
                <div className="absolute top-20 left-20 w-32 h-32 bg-white/5 rounded-full blur-xl animate-pulse"></div>
                <div className="absolute bottom-32 right-32 w-48 h-48 bg-white/5 rounded-full blur-xl animate-pulse delay-1000"></div>
                <div className="absolute top-1/2 left-1/4 w-24 h-24 bg-white/5 rounded-full blur-xl animate-pulse delay-500"></div>
              </div>

              <div className="relative z-10 text-center text-white max-w-6xl mx-auto px-4">
                <div className="animate-fade-in-up">
                  <Chip
                    variant="flat"
                    size="lg"
                    className="mb-6 bg-orange-500/90 text-white backdrop-blur-sm border border-orange-400/50"
                    classNames={{
                      content: "flex items-center justify-center",
                    }}
                  >
                    <Star className="w-4 h-4 mr-2" />
                    {slide.subtitle}
                  </Chip>
                  <h1 className="text-5xl md:text-8xl font-bold mb-8 leading-tight text-white">
                    {slide.title}
                  </h1>
                  <p className="text-xl md:text-2xl mb-10 max-w-4xl mx-auto leading-relaxed text-gray-100">
                    {slide.description}
                  </p>
                  <div className="flex flex-wrap justify-center gap-4 mb-10">
                    {slide.features.map((feature, idx) => (
                      <Chip
                        key={idx}
                        variant="flat"
                        size="lg"
                        className="bg-white/20 backdrop-blur-sm text-white border border-white/30"
                        classNames={{
                          content: "flex items-center justify-center",
                        }}
                      >
                        <Zap className="w-4 h-4 mr-2" />
                        {feature}
                      </Chip>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    <Button
                      size="lg"
                      className="text-lg px-10 py-4 bg-blue-600 hover:bg-blue-700 text-white hover:shadow-2xl transform hover:scale-105 transition-all"
                      endContent={<ArrowRight className="w-5 h-5" />}
                    >
                      {slide.cta}
                    </Button>
                    <Button
                      variant="bordered"
                      size="lg"
                      className="text-lg px-10 py-4 border-white/50 text-white hover:bg-white hover:text-gray-900 transition-all"
                      startContent={<PlayCircle className="w-5 h-5" />}
                    >
                      Watch Demo
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Enhanced Navigation Controls */}
        <Button
          isIconOnly
          size="lg"
          className="absolute left-6 top-1/2 transform -translate-y-1/2 z-20 bg-white/20 backdrop-blur-md hover:bg-white/30 transition-all"
          onPress={prevSlide}
        >
          <ChevronLeft className="w-7 h-7 text-white" />
        </Button>
        <Button
          isIconOnly
          size="lg"
          className="absolute right-6 top-1/2 transform -translate-y-1/2 z-20 bg-white/20 backdrop-blur-md hover:bg-white/30 transition-all"
          onPress={nextSlide}
        >
          <ChevronRight className="w-7 h-7 text-white" />
        </Button>

        {/* Enhanced Slide Indicators */}
        <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2 z-20 flex space-x-3">
          {HERO_SLIDES.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`relative transition-all duration-500 ${index === currentSlide ? "w-12 h-3" : "w-3 h-3"
                }`}
            >
              <div
                className={`absolute inset-0 rounded-full transition-all duration-500 ${index === currentSlide
                    ? "bg-white shadow-lg"
                    : "bg-white/50 hover:bg-white/70"
                  }`}
              />
            </button>
          ))}
        </div>

        {/* Scroll Indicator */}
        <div className="absolute bottom-8 right-8 z-20 animate-bounce">
          <div className="w-6 h-10 border-2 border-white/50 rounded-full flex justify-center">
            <div className="w-1 h-3 bg-white/50 rounded-full mt-2 animate-pulse"></div>
          </div>
        </div>
      </section>

      {/* Enhanced Stats Section */}
      <section
        id="about"
        className="py-20 bg-white dark:bg-gray-800 relative overflow-hidden"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-gray-800 dark:to-gray-900"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            data-animate
            id="stats-section"
            className={`transition-all duration-1000 ${isVisible["stats-section"]
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-10"
              }`}
          >
            <div className="text-center mb-16">
              <Chip
                variant="flat"
                size="lg"
                className="mb-4 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-200 dark:border-blue-700"
                classNames={{
                  content: "flex items-center justify-center",
                }}
              >
                <TrendingUp className="w-4 h-4 mr-2" />
                Our Achievements
              </Chip>
              <h2 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white mb-6">
                Numbers That Speak
              </h2>
              <p className="text-xl text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
                Over a decade of excellence in delivering world-class
                engineering and IT solutions
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
              {STATS.map((stat, index) => (
                <Card
                  key={index}
                  className="group hover:scale-105 transition-all duration-500 bg-white dark:bg-gray-800 border-0 shadow-xl hover:shadow-2xl"
                >
                  <CardBody className="text-center p-8">
                    <div
                      className={`flex items-center justify-center w-20 h-20 bg-gradient-to-br ${stat.color} rounded-2xl mb-6 mx-auto group-hover:scale-110 transition-transform shadow-lg`}
                    >
                      <stat.icon className="w-10 h-10 text-white" />
                    </div>
                    <h3 className="text-4xl font-bold text-gray-900 dark:text-white mb-3 group-hover:text-blue-600 transition-colors">
                      {stat.value}
                    </h3>
                    <p className="text-gray-600 dark:text-gray-400 font-medium">
                      {stat.label}
                    </p>
                  </CardBody>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Enhanced Services Section */}
      <section
        id="services"
        className="py-24 bg-gradient-to-br from-gray-50 to-blue-50 dark:from-gray-900 dark:to-gray-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            data-animate
            id="services-header"
            className={`text-center mb-20 transition-all duration-1000 ${isVisible["services-header"]
                ? "opacity-100 translate-y-0"
                : "opacity-0 translate-y-10"
              }`}
          >
            <Chip
              color="primary"
              variant="flat"
              size="lg"
              className="mb-6"
              classNames={{
                content: "flex items-center justify-center",
              }}
            >
              <Layers className="w-4 h-4 mr-2" />
              WHAT WE DO
            </Chip>
            <h2 className="text-5xl md:text-6xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-indigo-600 bg-clip-text text-transparent mb-8">
              Our Expertise
            </h2>
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-4xl mx-auto leading-relaxed">
              STEPRON's clients are assured of transparent business practices,
              cost effective solutions & high quality services that drive
              innovation and growth.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-8">
            {SERVICES.map((service, index) => (
              <Card
                key={index}
                className={`group hover:scale-[1.02] hover:shadow-2xl transition-all duration-500 ${service.bgColor} border-0 backdrop-blur-sm h-full overflow-hidden`}
                data-animate
                id={`service-${index}`}
              >
                <CardHeader className="pb-4 relative">
                  <div className="flex items-start justify-between w-full mb-4">
                    <div className="text-5xl mb-2 group-hover:scale-110 transition-transform duration-300">
                      {service.image}
                    </div>
                    <div
                      className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-white/90 dark:bg-gray-800/90 shadow-lg group-hover:scale-110 group-hover:rotate-6 transition-all duration-300 backdrop-blur-sm`}
                    >
                      <service.icon
                        className={`w-6 h-6 ${service.color} group-hover:scale-110 transition-transform`}
                      />
                    </div>
                  </div>
                  <h3 className="ml-2 text-xl font-bold text-gray-900 dark:text-white group-hover:text-blue-600 transition-colors duration-300 leading-tight">
                    {service.title}
                  </h3>
                </CardHeader>

                <CardBody className="pt-0 flex flex-col h-full">
                  <p className="text-gray-600 dark:text-gray-400 mb-6 leading-relaxed text-sm flex-grow">
                    {service.description}
                  </p>

                  <div className="space-y-3 mb-6">
                    {service.features.map((feature, idx) => (
                      <div
                        key={idx}
                        className="flex items-start text-sm text-gray-600 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-300 transition-colors"
                      >
                        <CheckCircle className="w-4 h-4 text-green-500 mr-3 flex-shrink-0 mt-0.5 group-hover:text-green-600 transition-colors" />
                        <span className="leading-relaxed">{feature}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-auto pt-2">
                    <Button
                      color="primary"
                      variant="light"
                      size="md"
                      className="w-full group-hover:bg-blue-600 group-hover:text-white transition-all duration-300 font-medium"
                      endContent={
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
                      }
                    >
                      Learn More
                    </Button>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* New Process Section */}
      <section id="process" className="py-24 bg-white dark:bg-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-20">
            <Chip
              color="warning"
              variant="flat"
              size="lg"
              className="mb-6"
              classNames={{
                content: "flex items-center justify-center",
              }}
            >
              <Clock className="w-4 h-4 mr-2" />
              OUR PROCESS
            </Chip>
            <h2 className="text-5xl md:text-6xl font-bold text-gray-900 dark:text-white mb-8">
              How We Work
            </h2>
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-3xl mx-auto">
              Our proven methodology ensures successful project delivery every
              time
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {PROCESS_STEPS.map((step, index) => (
              <div key={index} className="relative group">
                <Card className="h-full bg-white dark:bg-gray-800 hover:shadow-2xl transition-all duration-500 border-0 group-hover:scale-105">
                  <CardBody className="p-8 text-center">
                    <div
                      className={`flex items-center justify-center w-20 h-20 bg-gradient-to-br ${step.color} rounded-2xl mb-6 mx-auto group-hover:scale-110 transition-transform shadow-lg`}
                    >
                      <step.icon className="w-10 h-10 text-white" />
                    </div>
                    <div className="text-3xl font-bold text-gray-300 dark:text-gray-600 mb-2">
                      {step.step}
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                      {step.title}
                    </h3>
                    <p className="text-gray-600 dark:text-gray-400 leading-relaxed">
                      {step.description}
                    </p>
                  </CardBody>
                </Card>
                {index < PROCESS_STEPS.length - 1 && (
                  <div className="hidden lg:block absolute top-1/2 -right-4 transform -translate-y-1/2 z-10">
                    <ArrowRight className="w-8 h-8 text-blue-400" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Enhanced Portfolio Section */}
      <section
        id="portfolio"
        className="py-24 bg-gradient-to-br from-gray-50 to-purple-50 dark:from-gray-900 dark:to-gray-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-20">
            <Chip
              color="success"
              variant="flat"
              size="lg"
              className="mb-6"
              classNames={{
                content: "flex items-center justify-center",
              }}
            >
              <Eye className="w-4 h-4 mr-2" />
              PORTFOLIO
            </Chip>
            <h2 className="text-5xl md:text-6xl font-bold bg-gradient-to-r from-purple-600 via-blue-600 to-indigo-600 bg-clip-text text-transparent mb-8">
              Our Work
            </h2>
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-3xl mx-auto">
              Showcasing some of our most impactful projects across different
              industries
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {PORTFOLIO_ITEMS.map((item, index) => (
              <Card
                key={index}
                className="group cursor-pointer hover:scale-105 transition-all duration-500 border-0 shadow-xl hover:shadow-2xl bg-white dark:bg-gray-800"
                onPress={() => openPortfolioModal(item)}
              >
                <div
                  className={`h-64 ${item.image} relative overflow-hidden rounded-t-lg`}
                >
                  <div className="absolute inset-0 bg-black/40 group-hover:bg-black/60 transition-all duration-300"></div>
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-300">
                    <Button color="primary" variant="solid" size="lg">
                      <Eye className="w-5 h-5 mr-2" />
                      View Details
                    </Button>
                  </div>
                  <Chip
                    color="primary"
                    variant="flat"
                    className="absolute top-4 left-4 bg-white/20 backdrop-blur-sm text-white"
                  >
                    {item.category}
                  </Chip>
                </div>
                <CardBody className="p-6">
                  <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-3 group-hover:text-blue-600 transition-colors">
                    {item.title}
                  </h3>
                  <p className="text-gray-600 dark:text-gray-400 mb-4 leading-relaxed">
                    {item.description}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {item.tech.map((tech, idx) => (
                      <Chip key={idx} size="sm" variant="flat" color="primary">
                        {tech}
                      </Chip>
                    ))}
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Enhanced Testimonials Section */}
      <section className="py-24 bg-white dark:bg-gray-800 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-50 via-purple-50 to-pink-50 dark:from-gray-800 dark:via-gray-900 dark:to-gray-800"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-20">
            <Chip
              color="warning"
              variant="flat"
              size="lg"
              className="mb-6"
              classNames={{
                content: "flex items-center justify-center",
              }}
            >
              <Star className="w-4 h-4 mr-2" />
              Client Speak
            </Chip>
            <h2 className="text-5xl md:text-6xl font-bold text-gray-900 dark:text-white mb-8">
              Success Stories
            </h2>
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-3xl mx-auto">
              We are awesome, but don't just take our word for it - hear from
              our satisfied clients
            </p>
          </div>

          <div className="relative max-w-6xl mx-auto">
            <div className="overflow-hidden rounded-2xl">
              <div
                className="flex transition-transform duration-700 ease-in-out"
                style={{
                  transform: `translateX(-${currentTestimonial * 100}%)`,
                }}
              >
                {TESTIMONIALS.map((testimonial, index) => (
                  <Card
                    key={index}
                    className="flex-shrink-0 w-full bg-white dark:bg-gray-800 border-0 shadow-2xl"
                  >
                    <CardBody className="p-12 text-center">
                      <div className="flex justify-center mb-6">
                        {[...Array(testimonial.rating)].map((_, i) => (
                          <Star
                            key={i}
                            className="w-6 h-6 text-yellow-400 fill-current"
                          />
                        ))}
                      </div>
                      <blockquote className="text-2xl text-gray-700 dark:text-gray-300 mb-8 italic leading-relaxed font-light">
                        "{testimonial.content}"
                      </blockquote>
                      <div className="flex items-center justify-center space-x-4">
                        <Avatar
                          name={testimonial.avatar}
                          className="w-16 h-16"
                          color="primary"
                          size="lg"
                        />
                        <div className="text-left">
                          <h4 className="font-bold text-xl text-gray-900 dark:text-white">
                            {testimonial.name}
                          </h4>
                          <p className="text-gray-600 dark:text-gray-400">
                            {testimonial.position}
                          </p>
                          <p className="text-sm text-gray-500 dark:text-gray-500">
                            {testimonial.company}
                          </p>
                          <Chip
                            size="sm"
                            color="primary"
                            variant="flat"
                            className="mt-2"
                          >
                            {testimonial.project}
                          </Chip>
                        </div>
                      </div>
                    </CardBody>
                  </Card>
                ))}
              </div>
            </div>

            <div className="flex justify-center mt-8 space-x-3">
              {TESTIMONIALS.map((_, index) => (
                <button
                  key={index}
                  onClick={() => setCurrentTestimonial(index)}
                  className={`relative transition-all duration-500 ${index === currentTestimonial ? "w-12 h-3" : "w-3 h-3"
                    }`}
                >
                  <div
                    className={`absolute inset-0 rounded-full transition-all duration-500 ${index === currentTestimonial
                        ? "bg-gradient-to-r from-blue-600 to-purple-600 shadow-lg"
                        : "bg-gray-300 dark:bg-gray-600 hover:bg-gray-400"
                      }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Enhanced CTA Section */}
      <section className="py-24 bg-gradient-to-br from-blue-600 via-purple-600 to-indigo-800 relative overflow-hidden">
        <Particles />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Chip
            color="warning"
            variant="flat"
            size="lg"
            className="mb-6 bg-white/20 backdrop-blur-sm text-white"
            classNames={{
              content: "flex items-center justify-center",
            }}
          >
            <Zap className="w-4 h-4 mr-2" />
            GET STARTED
          </Chip>
          <h2 className="text-5xl md:text-6xl font-bold text-white mb-8 leading-tight">
            Ready to Transform Your Business?
          </h2>
          <p className="text-2xl text-blue-100 mb-12 max-w-4xl mx-auto leading-relaxed">
            Let's discuss how STEPRON Technologies can help accelerate your
            development cycle, reduce costs, and drive innovation in your
            industry.
          </p>
          <div className="flex flex-col sm:flex-row gap-6 justify-center mb-12">
            <Button
              color="warning"
              size="lg"
              className="text-xl px-12 py-4 bg-gradient-to-r from-orange-500 to-red-500 hover:shadow-2xl transform hover:scale-105 transition-all"
              endContent={<ArrowRight className="w-6 h-6" />}
            >
              Start Your Project
            </Button>
            <Button
              variant="bordered"
              size="lg"
              className="text-xl px-12 py-4 border-white/50 text-white hover:bg-white hover:text-gray-900 transition-all"
              startContent={<Download className="w-6 h-6" />}
            >
              Download Brochure
            </Button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 max-w-4xl mx-auto">
            <div className="text-center">
              <CheckCircle className="w-8 h-8 text-green-400 mx-auto mb-2" />
              <p className="text-white font-medium">Free Consultation</p>
            </div>
            <div className="text-center">
              <Shield className="w-8 h-8 text-blue-400 mx-auto mb-2" />
              <p className="text-white font-medium">Quality Assured</p>
            </div>
            <div className="text-center">
              <Clock className="w-8 h-8 text-purple-400 mx-auto mb-2" />
              <p className="text-white font-medium">On-Time Delivery</p>
            </div>
            <div className="text-center">
              <Users className="w-8 h-8 text-pink-400 mx-auto mb-2" />
              <p className="text-white font-medium">Expert Team</p>
            </div>
          </div>
        </div>
      </section>

      {/* Enhanced Contact Section */}
      <section id="contact" className="py-24 bg-gray-50 dark:bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-20">
            <Chip
              color="primary"
              variant="flat"
              size="lg"
              className="mb-6"
              classNames={{
                content: "flex items-center justify-center",
              }}
            >
              <Mail className="w-4 h-4 mr-2" />
              GET IN TOUCH
            </Chip>
            <h2 className="text-5xl md:text-6xl font-bold text-gray-900 dark:text-white mb-8">
              We would love to hear from you
            </h2>
            <p className="text-xl text-gray-600 dark:text-gray-400 max-w-3xl mx-auto">
              Ready to start your next project? Contact us today for a free
              consultation
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
            <div>
              <Card className="p-8 bg-white dark:bg-gray-800 border-0 shadow-xl">
                <h3 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">
                  Send us a message
                </h3>
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Input
                      label="First Name"
                      placeholder="Your first name"
                      variant="bordered"
                      size="lg"
                    />
                    <Input
                      label="Last Name"
                      placeholder="Your last name"
                      variant="bordered"
                      size="lg"
                    />
                  </div>
                  <Input
                    label="Email"
                    placeholder="your.email@example.com"
                    variant="bordered"
                    size="lg"
                    type="email"
                  />
                  <Input
                    label="Subject"
                    placeholder="What's this about?"
                    variant="bordered"
                    size="lg"
                  />
                  <Textarea
                    label="Message"
                    placeholder="Tell us about your project..."
                    variant="bordered"
                    size="lg"
                    minRows={4}
                  />
                  <Button
                    color="primary"
                    size="lg"
                    className="w-full bg-gradient-to-r from-blue-600 to-purple-600"
                    endContent={<Send className="w-5 h-5" />}
                  >
                    Send Message
                  </Button>
                </div>
              </Card>
            </div>

            <div className="space-y-8">
              <Card className="p-8 bg-gradient-to-br from-blue-600 to-purple-600 text-white border-0 shadow-xl">
                <h3 className="text-2xl font-bold mb-6">Contact Information</h3>
                <div className="space-y-6">
                  <div className="flex items-start space-x-4">
                    <MapPin className="w-6 h-6 text-blue-200 mt-1 flex-shrink-0" />
                    <div>
                      <h4 className="font-semibold mb-1">Address</h4>
                      <p className="text-blue-100 leading-relaxed">
                        Pride House, 302-303, S. No. 108/7,
                        <br />
                        University Road, Shivaji Nagar,
                        <br />
                        Pune - 411016, Maharashtra, INDIA
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4">
                    <Phone className="w-6 h-6 text-blue-200" />
                    <div>
                      <h4 className="font-semibold mb-1">Phone</h4>
                      <p className="text-blue-100">+91 20 2563 6693</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4">
                    <Mail className="w-6 h-6 text-blue-200" />
                    <div>
                      <h4 className="font-semibold mb-1">Email</h4>
                      <p className="text-blue-100">info@steprontech.com</p>
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="p-8 bg-white dark:bg-gray-800 border-0 shadow-xl">
                <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                  Why Choose STEPRON?
                </h3>
                <div className="space-y-4">
                  {[
                    "10+ Years of Experience",
                    "570+ Successfully Completed Projects",
                    "40+ Expert Team Members",
                    "24/7 Customer Support",
                    "Quality Assurance Guarantee",
                  ].map((item, index) => (
                    <div key={index} className="flex items-center space-x-3">
                      <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
                      <span className="text-gray-600 dark:text-gray-400">
                        {item}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Enhanced Footer */}
      <footer className="bg-gray-900 text-white py-20 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-blue-900 to-purple-900"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
            <div className="lg:col-span-2">
              <div className="flex items-center space-x-3 mb-6">
                <div className="w-14 h-14 bg-gradient-to-br from-blue-600 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg">
                  <span className="text-white font-bold text-2xl">S</span>
                </div>
                <div>
                  <span className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                    STEPRON
                  </span>
                  <p className="text-gray-400 text-sm">
                    Technologies Pvt. Ltd.
                  </p>
                </div>
              </div>
              <p className="text-gray-300 mb-6 leading-relaxed max-w-md">
                Leading outsourcing provider to the Architectural, Engineering
                and Construction (AEC), Mechanical Engineering and IT
                industries. We enable faster execution and enhance scalability.
              </p>
              <div className="flex space-x-4">
                {["facebook", "twitter", "linkedin", "instagram"].map(
                  (social) => {
                    const IconComponent = socialIcons[social];
                    return (
                      <Button
                        key={social}
                        isIconOnly
                        variant="flat"
                        className="bg-white/10 hover:bg-white/20 text-white"
                      >
                        <IconComponent className="w-5 h-5" />
                      </Button>
                    );
                  },
                )}
              </div>
            </div>

            <div>
              <h3 className="text-xl font-bold mb-6 text-white">Quick Links</h3>
              <ul className="space-y-3">
                {[
                  "Home",
                  "About Us",
                  "Services",
                  "Portfolio",
                  "Career",
                  "Contact",
                ].map((link) => (
                  <li key={link}>
                    <a
                      href={`#${link.toLowerCase().replace(" ", "-")}`}
                      className="text-gray-300 hover:text-blue-400 transition-colors duration-300 flex items-center group"
                    >
                      <ArrowRight className="w-4 h-4 mr-2 opacity-0 group-hover:opacity-100 transition-opacity" />
                      {link}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xl font-bold mb-6 text-white">
                Our Services
              </h3>
              <ul className="space-y-3">
                {[
                  "Architectural",
                  "BIM Services",
                  "Civil Engineering",
                  "Land Surveying",
                  "Mechanical",
                  "IT Services",
                ].map((service) => (
                  <li key={service}>
                    <a
                      href="#services"
                      className="text-gray-300 hover:text-blue-400 transition-colors duration-300 flex items-center group"
                    >
                      <ArrowRight className="w-4 h-4 mr-2 opacity-0 group-hover:opacity-100 transition-opacity" />
                      {service}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="border-t border-gray-700 mt-16 pt-8">
            <div className="flex flex-col md:flex-row justify-between items-center">
              <p className="text-gray-400 text-center md:text-left">
                Copyright © 2025 STEPRON Technologies Pvt. Ltd. All Rights
                Reserved.
              </p>
              <div className="flex space-x-6 mt-4 md:mt-0">
                <a
                  href="#"
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  Privacy Policy
                </a>
                <a
                  href="#"
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  Terms of Service
                </a>
                <a
                  href="#"
                  className="text-gray-400 hover:text-white transition-colors"
                >
                  Sitemap
                </a>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Portfolio Modal */}
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="5xl"
        classNames={{
          body: "py-6",
          backdrop: "bg-black/50 backdrop-opacity-40",
          base: "border-none bg-white dark:bg-gray-900",
          header: "border-b-[1px] border-gray-200 dark:border-gray-700",
          footer: "border-t-[1px] border-gray-200 dark:border-gray-700",
        }}
      >
        <ModalContent>
          {selectedPortfolio && (
            <>
              <ModalHeader className="flex flex-col gap-1">
                <h2 className="text-2xl font-bold">
                  {selectedPortfolio.title}
                </h2>
                <Chip color="primary" variant="flat">
                  {selectedPortfolio.category}
                </Chip>
              </ModalHeader>
              <ModalBody>
                <div
                  className={`h-80 ${selectedPortfolio.image} rounded-lg mb-6 relative`}
                >
                  <div className="absolute inset-0 bg-black/40 rounded-lg"></div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <PlayCircle className="w-20 h-20 text-white/80" />
                  </div>
                </div>
                <p className="text-lg text-gray-600 dark:text-gray-400 mb-6 leading-relaxed">
                  {selectedPortfolio.description}
                </p>
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold">Technologies Used:</h3>
                  <div className="flex flex-wrap gap-3">
                    {selectedPortfolio.tech.map((tech, idx) => (
                      <Chip key={idx} color="primary" variant="flat" size="lg">
                        {tech}
                      </Chip>
                    ))}
                  </div>
                </div>
              </ModalBody>
              <ModalFooter>
                <Button color="danger" variant="light" onPress={onClose}>
                  Close
                </Button>
                <Button color="primary">
                  <Eye className="w-4 h-4 mr-2" />
                  View Live Project
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Floating Action Button */}
      <div className="fixed bottom-8 right-8 z-50">
        <Button
          isIconOnly
          color="primary"
          size="lg"
          className="w-16 h-16 bg-gradient-to-r from-blue-600 to-purple-600 shadow-2xl hover:shadow-3xl transform hover:scale-110 transition-all animate-pulse"
        >
          <Phone className="w-8 h-8" />
        </Button>
      </div>
    </div>
  );
}
